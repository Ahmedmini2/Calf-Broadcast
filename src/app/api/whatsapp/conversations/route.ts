import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { newId, normalizePhone } from '@/lib/utils';
import { triggerPusherEvent } from '@/lib/pusher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const supabase = getAdminClient();
  const params = req.nextUrl.searchParams;
  const status = params.get('status');
  const search = params.get('search');
  const unreadOnly = params.get('unreadOnly');
  const agentId = params.get('agentId');

  let query = supabase
    .from('whatsapp_conversations')
    .select('*')
    .order('last_message_at', { ascending: false })
    .limit(200);

  if (status) query = query.eq('status', status);
  if (agentId) query = query.eq('agent_id', agentId);
  if (unreadOnly === '1') query = query.gt('unread_count', 0);
  if (search) {
    const like = `%${search}%`;
    query = query.or(`contact_name.ilike.${like},contact_phone.ilike.${like}`);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(
    { conversations: data ?? [] },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } },
  );
}

export async function POST(req: NextRequest) {
  const supabase = getAdminClient();
  const body = await req.json().catch(() => ({}));
  const phone = normalizePhone(body.phone);
  if (!phone) return NextResponse.json({ error: 'Invalid phone' }, { status: 400 });
  const name = String(body.name ?? phone).trim();

  const { data: existing } = await supabase
    .from('whatsapp_conversations')
    .select('*')
    .eq('contact_phone', phone)
    .maybeSingle();

  if (existing) return NextResponse.json({ conversation: existing });

  const id = newId('conv');
  const { data, error } = await supabase
    .from('whatsapp_conversations')
    .insert({
      id,
      contact_name: name,
      contact_phone: phone,
      last_message_at: new Date().toISOString(),
      unread_count: 0,
      status: 'OPEN',
    })
    .select('*')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await triggerPusherEvent('whatsapp', 'whatsapp:conversation_updated', { conversationId: id });
  return NextResponse.json({ conversation: data });
}
