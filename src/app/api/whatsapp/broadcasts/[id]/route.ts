import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = getAdminClient();
  const { data: broadcast, error: bErr } = await supabase
    .from('broadcasts')
    .select('*, whatsapp_templates(id, name, body, language, header_type, header_media_url, buttons, variable_count)')
    .eq('id', id)
    .maybeSingle();
  if (bErr) return NextResponse.json({ error: bErr.message }, { status: 500 });
  if (!broadcast) return NextResponse.json({ error: 'not found' }, { status: 404 });

  const { data: recipients, error: rErr } = await supabase
    .from('broadcast_recipients')
    .select('*')
    .eq('broadcast_id', id)
    .order('created_at', { ascending: true })
    .limit(2000);
  if (rErr) return NextResponse.json({ error: rErr.message }, { status: 500 });

  return NextResponse.json({ broadcast, recipients: recipients ?? [] });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = getAdminClient();
  const { data: broadcast } = await supabase
    .from('broadcasts')
    .select('status')
    .eq('id', id)
    .maybeSingle();
  if (!broadcast) return NextResponse.json({ error: 'not found' }, { status: 404 });
  if (broadcast.status === 'SENDING') return NextResponse.json({ error: 'cannot delete while SENDING' }, { status: 400 });
  const { error } = await supabase.from('broadcasts').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
