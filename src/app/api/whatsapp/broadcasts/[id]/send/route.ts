import { NextRequest, NextResponse } from 'next/server';
import { after } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { sendMessage } from '@/lib/whatsapp/client';
import { triggerPusherEvent } from '@/lib/pusher';
import { newId, truncate } from '@/lib/utils';
import { auth } from '@/lib/auth';
import { buildTemplateComponents } from '@/lib/whatsapp/template-build';
import type { TemplateRow } from '@/types/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

async function authorize(req: NextRequest): Promise<boolean> {
  const cronSecret = req.headers.get('x-cron-secret');
  if (cronSecret && cronSecret === process.env.CRON_SECRET) return true;
  const session = await auth().catch(() => null);
  return !!session?.user;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ok = await authorize(req);
  if (!ok) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const supabase = getAdminClient();
  const { data: flipped, error: flipErr } = await supabase
    .from('broadcasts')
    .update({
      status: 'SENDING',
      started_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .in('status', ['DRAFT', 'SCHEDULED'])
    .select('*')
    .maybeSingle();
  if (flipErr) return NextResponse.json({ error: flipErr.message }, { status: 500 });
  if (!flipped) return NextResponse.json({ error: 'broadcast already sending or completed' }, { status: 400 });

  after(async () => {
    try {
      await runSendLoop(id);
    } catch (e) {
      console.error('send loop', e);
    }
  });

  return NextResponse.json({ accepted: true }, { status: 202 });
}

async function runSendLoop(broadcastId: string) {
  const supabase = getAdminClient();

  const { data: broadcast } = await supabase
    .from('broadcasts')
    .select('*')
    .eq('id', broadcastId)
    .maybeSingle();
  if (!broadcast || !broadcast.template_id) {
    await supabase.from('broadcasts').update({ status: 'FAILED', completed_at: new Date().toISOString() }).eq('id', broadcastId);
    return;
  }

  const { data: template } = await supabase
    .from('whatsapp_templates')
    .select('*')
    .eq('id', broadcast.template_id)
    .maybeSingle<TemplateRow>();
  if (!template || template.status !== 'APPROVED') {
    await supabase.from('broadcasts').update({ status: 'FAILED', completed_at: new Date().toISOString() }).eq('id', broadcastId);
    return;
  }

  const { data: recipients } = await supabase
    .from('broadcast_recipients')
    .select('*')
    .eq('broadcast_id', broadcastId)
    .eq('status', 'PENDING')
    .order('created_at', { ascending: true });

  const variables = (broadcast.template_vars ?? {}) as Record<string, string>;
  const { components, renderedBody } = buildTemplateComponents({ template, variables });

  let sentSoFar = 0;
  let failedSoFar = 0;
  let processed = 0;

  for (const r of recipients ?? []) {
    const to = r.phone.replace(/^\+/, '');
    const result = await sendMessage({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: template.name,
        language: { code: template.language },
        components,
      },
    });

    if (result.error) {
      const errStr = truncate(result.error.message ?? 'send error', 500);
      await supabase
        .from('broadcast_recipients')
        .update({ status: 'FAILED', error: errStr })
        .eq('id', r.id);
      failedSoFar++;
    } else {
      const wamid = result.messages?.[0]?.id ?? null;
      await supabase
        .from('broadcast_recipients')
        .update({ status: 'SENT', whatsapp_msg_id: wamid, sent_at: new Date().toISOString() })
        .eq('id', r.id);
      sentSoFar++;

      // Mirror in chat inbox
      try {
        await mirrorOutboundToChat({
          phone: r.phone,
          contactName: r.contact_name ?? r.phone,
          renderedBody,
          wamid,
        });
      } catch (e) {
        console.error('mirror to chat', e);
      }
    }

    processed++;

    // Update aggregates every 5 messages
    if (processed % 5 === 0) {
      await supabase
        .from('broadcasts')
        .update({
          sent_count: sentSoFar + (await countByStatus(broadcastId, ['DELIVERED', 'READ'])),
          failed_count: failedSoFar,
          updated_at: new Date().toISOString(),
        })
        .eq('id', broadcastId);
      await triggerPusherEvent(`broadcast-${broadcastId}`, 'broadcast:progress', {
        sent: sentSoFar,
        failed: failedSoFar,
        processed,
      });
    }

    await new Promise((res) => setTimeout(res, 60));
  }

  // Finalise
  const finalStatus = sentSoFar === 0 && failedSoFar > 0 ? 'FAILED' : 'COMPLETED';
  await supabase
    .from('broadcasts')
    .update({
      status: finalStatus,
      completed_at: new Date().toISOString(),
      sent_count: sentSoFar,
      failed_count: failedSoFar,
      updated_at: new Date().toISOString(),
    })
    .eq('id', broadcastId);

  await triggerPusherEvent(`broadcast-${broadcastId}`, 'broadcast:progress', {
    sent: sentSoFar,
    failed: failedSoFar,
    final: finalStatus,
  });
}

async function countByStatus(broadcastId: string, statuses: string[]): Promise<number> {
  const supabase = getAdminClient();
  const { count } = await supabase
    .from('broadcast_recipients')
    .select('id', { count: 'exact', head: true })
    .eq('broadcast_id', broadcastId)
    .in('status', statuses);
  return count ?? 0;
}

async function mirrorOutboundToChat(args: {
  phone: string;
  contactName: string;
  renderedBody: string;
  wamid: string | null;
}) {
  const supabase = getAdminClient();
  const { phone, contactName, renderedBody, wamid } = args;

  const { data: existing } = await supabase
    .from('whatsapp_conversations')
    .select('*')
    .eq('contact_phone', phone)
    .maybeSingle();

  let conversationId: string;
  if (!existing) {
    conversationId = newId('conv');
    await supabase.from('whatsapp_conversations').insert({
      id: conversationId,
      contact_name: contactName,
      contact_phone: phone,
      last_message: renderedBody,
      last_message_at: new Date().toISOString(),
      unread_count: 0,
      status: 'OPEN',
    });
  } else {
    conversationId = existing.id;
    await supabase
      .from('whatsapp_conversations')
      .update({
        last_message: renderedBody,
        last_message_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', conversationId);
  }

  const messageRowId = newId('msg');
  await supabase.from('whatsapp_messages').insert({
    id: messageRowId,
    conversation_id: conversationId,
    whatsapp_msg_id: wamid,
    direction: 'outbound',
    sender_name: 'Broadcast',
    body: renderedBody,
    status: 'sent',
    is_read: true,
  });

  await triggerPusherEvent(`conversation-${conversationId}`, 'whatsapp:new_message', {
    id: messageRowId,
    conversationId,
    direction: 'outbound',
    body: renderedBody,
  });
  await triggerPusherEvent('whatsapp', 'whatsapp:conversation_updated', { conversationId });
}
