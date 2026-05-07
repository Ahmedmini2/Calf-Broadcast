import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { uploadToBucket, extFromMime } from '@/lib/supabase/storage';
import { sendMessage } from '@/lib/whatsapp/client';
import { triggerPusherEvent } from '@/lib/pusher';
import { newId } from '@/lib/utils';
import { auth } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const VIDEO_MIMES = new Set(['video/mp4', 'video/3gpp']);
const AUDIO_MIMES = new Set(['audio/aac', 'audio/mp4', 'audio/mpeg', 'audio/amr', 'audio/ogg']);
const DOC_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
]);
const MAX_BYTES = 64 * 1024 * 1024;

function classify(mime: string): 'image' | 'video' | 'audio' | 'document' | null {
  const m = mime.toLowerCase().split(';')[0].trim();
  if (IMAGE_MIMES.has(m)) return 'image';
  if (VIDEO_MIMES.has(m)) return 'video';
  if (AUDIO_MIMES.has(m)) return 'audio';
  if (DOC_MIMES.has(m)) return 'document';
  return null;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth().catch(() => null);
  const supabase = getAdminClient();

  const form = await req.formData();
  const file = form.get('file');
  const caption = (form.get('caption') as string | null) ?? null;
  if (!(file instanceof Blob)) return NextResponse.json({ error: 'file required' }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'file too large (max 64MB)' }, { status: 400 });

  const mime = file.type || 'application/octet-stream';
  const kind = classify(mime);
  if (!kind) return NextResponse.json({ error: `Unsupported mime: ${mime}` }, { status: 400 });

  const { data: conversation } = await supabase
    .from('whatsapp_conversations')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (!conversation) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });

  const ext = extFromMime(mime);
  const path = `${id}/${newId('m').replace('m_', '')}.${ext}`;
  const buffer = await file.arrayBuffer();
  const publicUrl = await uploadToBucket('whatsapp_media', path, buffer, mime);

  const filename = (file as File).name ?? `file.${ext}`;
  const to = conversation.contact_phone.replace(/^\+/, '');
  const payload: Record<string, unknown> = {
    messaging_product: 'whatsapp',
    to,
    type: kind,
  };
  if (kind === 'image') payload.image = caption ? { link: publicUrl, caption } : { link: publicUrl };
  if (kind === 'video') payload.video = caption ? { link: publicUrl, caption } : { link: publicUrl };
  if (kind === 'audio') payload.audio = { link: publicUrl };
  if (kind === 'document') {
    payload.document = caption
      ? { link: publicUrl, caption, filename }
      : { link: publicUrl, filename };
  }

  const result = await sendMessage(payload);
  if (result.error) return NextResponse.json({ error: result.error.message }, { status: 502 });
  const wamid = result.messages?.[0]?.id ?? null;

  const senderName = session?.user?.name ?? 'Agent';
  const messageRowId = newId('msg');
  const { data: msgRow, error: insErr } = await supabase
    .from('whatsapp_messages')
    .insert({
      id: messageRowId,
      conversation_id: id,
      whatsapp_msg_id: wamid,
      direction: 'outbound',
      sender_name: senderName,
      body: caption,
      media_url: publicUrl,
      media_type: kind,
      status: 'sent',
      is_read: true,
    })
    .select('*')
    .single();
  if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });

  const snippet = caption ?? `[${kind}]`;
  await supabase
    .from('whatsapp_conversations')
    .update({
      last_message: snippet,
      last_message_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  await triggerPusherEvent(`conversation-${id}`, 'whatsapp:new_message', msgRow);
  await triggerPusherEvent('whatsapp', 'whatsapp:conversation_updated', { conversationId: id });

  return NextResponse.json({ message: msgRow });
}
