import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { sendMessage } from '@/lib/whatsapp/client';
import { triggerPusherEvent } from '@/lib/pusher';
import { newId } from '@/lib/utils';
import { auth } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = getAdminClient();
  const { data, error } = await supabase
    .from('whatsapp_messages')
    .select('*')
    .eq('conversation_id', id)
    .order('created_at', { ascending: true })
    .limit(500);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await supabase
    .from('whatsapp_messages')
    .update({ is_read: true })
    .eq('conversation_id', id)
    .eq('direction', 'inbound')
    .eq('is_read', false);
  await supabase
    .from('whatsapp_conversations')
    .update({ unread_count: 0, updated_at: new Date().toISOString() })
    .eq('id', id);

  return NextResponse.json({ messages: data ?? [] });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth().catch(() => null);
  const supabase = getAdminClient();
  const body = await req.json().catch(() => ({}));
  const text = String(body.body ?? '').trim();
  if (!text) return NextResponse.json({ error: 'body required' }, { status: 400 });

  const { data: conversation } = await supabase
    .from('whatsapp_conversations')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (!conversation) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });

  const to = conversation.contact_phone.replace(/^\+/, '');
  const result = await sendMessage({
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'text',
    text: { preview_url: false, body: text },
  });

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
      body: text,
      status: 'sent',
      is_read: true,
    })
    .select('*')
    .single();
  if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });

  await supabase
    .from('whatsapp_conversations')
    .update({
      last_message: text,
      last_message_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  await triggerPusherEvent(`conversation-${id}`, 'whatsapp:new_message', msgRow);
  await triggerPusherEvent('whatsapp', 'whatsapp:conversation_updated', { conversationId: id });

  return NextResponse.json({ message: msgRow });
}
