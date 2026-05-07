import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { triggerPusherEvent } from '@/lib/pusher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = getAdminClient();

  const { data: conversation, error: cErr } = await supabase
    .from('whatsapp_conversations')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (cErr) return NextResponse.json({ error: cErr.message }, { status: 500 });
  if (!conversation) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const { data: messages, error: mErr } = await supabase
    .from('whatsapp_messages')
    .select('*')
    .eq('conversation_id', id)
    .order('created_at', { ascending: true })
    .limit(500);
  if (mErr) return NextResponse.json({ error: mErr.message }, { status: 500 });

  // Mark inbound as read; reset unread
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

  return NextResponse.json(
    { conversation, messages: messages ?? [] },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } },
  );
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = getAdminClient();
  const body = await req.json().catch(() => ({}));
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.status === 'string') update.status = body.status;
  if ('agentId' in body) update.agent_id = body.agentId ?? null;
  if (Array.isArray(body.tags)) update.tags = body.tags;

  const { data, error } = await supabase
    .from('whatsapp_conversations')
    .update(update)
    .eq('id', id)
    .select('*')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await triggerPusherEvent('whatsapp', 'whatsapp:conversation_updated', { conversationId: id });
  return NextResponse.json({ conversation: data });
}
