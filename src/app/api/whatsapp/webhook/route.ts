import { NextRequest, NextResponse } from 'next/server';
import { after } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { getMediaMeta, getMediaBytes } from '@/lib/whatsapp/client';
import { uploadToBucket, extFromMime } from '@/lib/supabase/storage';
import { triggerPusherEvent } from '@/lib/pusher';
import { newId, digitsToE164, truncate } from '@/lib/utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const mode = params.get('hub.mode');
  const verifyToken = params.get('hub.verify_token');
  const challenge = params.get('hub.challenge');
  if (mode === 'subscribe' && verifyToken && verifyToken === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new NextResponse(challenge ?? '', { status: 200 });
  }
  return new NextResponse('forbidden', { status: 403 });
}

interface MetaContact { wa_id: string; profile?: { name?: string } }
interface MetaMessage {
  id: string;
  from: string;
  type: string;
  text?: { body?: string };
  image?: { id: string; mime_type: string; caption?: string };
  video?: { id: string; mime_type: string; caption?: string };
  audio?: { id: string; mime_type: string };
  document?: { id: string; mime_type: string; caption?: string; filename?: string };
  sticker?: { id: string; mime_type: string };
}
interface MetaStatus {
  id: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  errors?: { code: number; title: string; message?: string }[];
}

export async function POST(req: NextRequest) {
  let payload: any;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ ok: true });
  }

  // 200 fast — process in background
  after(async () => {
    try {
      await processWebhook(payload);
    } catch (e) {
      console.error('webhook process error', e);
    }
  });

  return NextResponse.json({ ok: true });
}

async function processWebhook(payload: any) {
  const entries = payload?.entry ?? [];
  for (const entry of entries) {
    const changes = entry?.changes ?? [];
    for (const change of changes) {
      const value = change?.value ?? {};
      const contacts: MetaContact[] = value.contacts ?? [];
      const messages: MetaMessage[] = value.messages ?? [];
      const statuses: MetaStatus[] = value.statuses ?? [];

      for (const msg of messages) {
        await handleInboundMessage(msg, contacts);
      }
      for (const st of statuses) {
        await handleStatusUpdate(st);
      }
    }
  }
}

async function handleInboundMessage(msg: MetaMessage, contacts: MetaContact[]) {
  const supabase = getAdminClient();
  const phone = digitsToE164(msg.from);
  const contact = contacts.find((c) => c.wa_id === msg.from);
  const contactName = contact?.profile?.name ?? phone;

  let body: string | null = null;
  let mediaType: string | null = null;
  let mediaId: string | null = null;

  switch (msg.type) {
    case 'text':
      body = msg.text?.body ?? '';
      break;
    case 'image':
      body = msg.image?.caption ?? null;
      mediaType = 'image';
      mediaId = msg.image?.id ?? null;
      break;
    case 'video':
      body = msg.video?.caption ?? null;
      mediaType = 'video';
      mediaId = msg.video?.id ?? null;
      break;
    case 'audio':
      mediaType = 'audio';
      mediaId = msg.audio?.id ?? null;
      break;
    case 'document':
      body = msg.document?.caption ?? msg.document?.filename ?? null;
      mediaType = 'document';
      mediaId = msg.document?.id ?? null;
      break;
    case 'sticker':
      mediaType = 'image';
      mediaId = msg.sticker?.id ?? null;
      break;
    default:
      body = `[${msg.type}]`;
  }

  // Upsert conversation
  const { data: existing } = await supabase
    .from('whatsapp_conversations')
    .select('*')
    .eq('contact_phone', phone)
    .maybeSingle();

  const snippet = body ?? (mediaType ? `[${mediaType}]` : '');
  let conversationId: string;
  if (!existing) {
    conversationId = newId('conv');
    const { error } = await supabase.from('whatsapp_conversations').insert({
      id: conversationId,
      contact_name: contactName,
      contact_phone: phone,
      last_message: snippet,
      last_message_at: new Date().toISOString(),
      unread_count: 1,
      status: 'OPEN',
    });
    if (error) console.error('insert conversation', error);
  } else {
    conversationId = existing.id;
    await supabase
      .from('whatsapp_conversations')
      .update({
        last_message: snippet,
        last_message_at: new Date().toISOString(),
        unread_count: (existing.unread_count ?? 0) + 1,
        updated_at: new Date().toISOString(),
      })
      .eq('id', conversationId);
  }

  // Insert message
  const messageRowId = newId('msg');
  const { data: msgRow, error: insErr } = await supabase
    .from('whatsapp_messages')
    .insert({
      id: messageRowId,
      conversation_id: conversationId,
      whatsapp_msg_id: msg.id,
      direction: 'inbound',
      body,
      media_type: mediaType,
      media_url: null,
      status: 'delivered',
      is_read: false,
    })
    .select('*')
    .single();
  if (insErr) console.error('insert message', insErr);

  await triggerPusherEvent(`conversation-${conversationId}`, 'whatsapp:new_message', msgRow);
  await triggerPusherEvent('whatsapp', 'whatsapp:conversation_updated', { conversationId });

  // Async media re-host
  if (mediaId && mediaType) {
    after(async () => {
      try {
        const meta = await getMediaMeta(mediaId);
        const { buffer, mime } = await getMediaBytes(meta.url);
        const ext = extFromMime(meta.mime_type || mime);
        const path = `${conversationId}/inbound/${newId('m').replace('m_', '')}.${ext}`;
        const publicUrl = await uploadToBucket('whatsapp_media', path, buffer, meta.mime_type || mime);
        await supabase.from('whatsapp_messages').update({ media_url: publicUrl }).eq('id', messageRowId);
        await triggerPusherEvent(`conversation-${conversationId}`, 'whatsapp:media_ready', {
          messageId: messageRowId,
          mediaUrl: publicUrl,
        });
      } catch (e) {
        console.error('media rehost', e);
      }
    });
  }
}

async function handleStatusUpdate(st: MetaStatus) {
  const supabase = getAdminClient();
  const newStatus = st.status;
  const errMsg = st.errors?.[0] ? truncate(`${st.errors[0].code}: ${st.errors[0].title}`, 500) : null;

  // Update message
  const { data: msgRow } = await supabase
    .from('whatsapp_messages')
    .update({ status: newStatus })
    .eq('whatsapp_msg_id', st.id)
    .select('id, conversation_id')
    .maybeSingle();

  if (msgRow?.conversation_id) {
    await triggerPusherEvent(`conversation-${msgRow.conversation_id}`, 'whatsapp:status_update', {
      whatsappMsgId: st.id,
      status: newStatus,
    });
  }

  // Update broadcast recipient if any. Guard against out-of-order events:
  // never downgrade READ → DELIVERED → SENT, and FAILED is terminal.
  const recipientStatus = newStatus.toUpperCase() as 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';
  const STATUS_RANK: Record<string, number> = {
    PENDING: 0,
    SENT: 1,
    DELIVERED: 2,
    READ: 3,
    FAILED: 4,
  };

  const { data: existingRecipient } = await supabase
    .from('broadcast_recipients')
    .select('id, broadcast_id, status')
    .eq('whatsapp_msg_id', st.id)
    .maybeSingle();

  if (existingRecipient) {
    const currentRank = STATUS_RANK[existingRecipient.status as string] ?? 0;
    const newRank = STATUS_RANK[recipientStatus] ?? 0;
    const shouldUpdate = newRank > currentRank || existingRecipient.status === 'PENDING';

    if (shouldUpdate) {
      const update: Record<string, unknown> = { status: recipientStatus };
      if (newStatus === 'sent') update.sent_at = new Date().toISOString();
      if (newStatus === 'delivered') update.delivered_at = new Date().toISOString();
      if (newStatus === 'read') update.read_at = new Date().toISOString();
      if (errMsg) update.error = errMsg;

      await supabase
        .from('broadcast_recipients')
        .update(update)
        .eq('id', existingRecipient.id);
    } else if (errMsg) {
      // Still capture error message even if we don't downgrade status
      await supabase
        .from('broadcast_recipients')
        .update({ error: errMsg })
        .eq('id', existingRecipient.id);
    }

    await recomputeBroadcastCounts(existingRecipient.broadcast_id);
  }
}

export async function recomputeBroadcastCounts(broadcastId: string) {
  const supabase = getAdminClient();
  const { data: rows } = await supabase
    .from('broadcast_recipients')
    .select('status')
    .eq('broadcast_id', broadcastId);
  if (!rows) return;

  let sent = 0;
  let delivered = 0;
  let read = 0;
  let failed = 0;
  for (const r of rows) {
    const s = r.status as string;
    if (s === 'SENT' || s === 'DELIVERED' || s === 'READ') sent++;
    if (s === 'DELIVERED' || s === 'READ') delivered++;
    if (s === 'READ') read++;
    if (s === 'FAILED') failed++;
  }

  await supabase
    .from('broadcasts')
    .update({
      sent_count: sent,
      delivered_count: delivered,
      read_count: read,
      failed_count: failed,
      updated_at: new Date().toISOString(),
    })
    .eq('id', broadcastId);

  await triggerPusherEvent(`broadcast-${broadcastId}`, 'broadcast:progress', {
    sent,
    delivered,
    read,
    failed,
  });
}
