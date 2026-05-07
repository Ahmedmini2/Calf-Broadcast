import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { newId } from '@/lib/utils';
import { auth } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const supabase = getAdminClient();
  const { data, error } = await supabase
    .from('whatsapp_quick_replies')
    .select('*')
    .order('shortcut', { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ quickReplies: data ?? [] });
}

export async function POST(req: NextRequest) {
  const session = await auth().catch(() => null);
  const supabase = getAdminClient();
  const body = await req.json().catch(() => ({}));
  const shortcut = String(body.shortcut ?? '').trim();
  const text = String(body.text ?? '').trim();
  if (!shortcut || !text) return NextResponse.json({ error: 'shortcut & text required' }, { status: 400 });

  const id = newId('qr');
  const { data, error } = await supabase
    .from('whatsapp_quick_replies')
    .insert({ id, shortcut, text, created_by: session?.user?.id ?? null })
    .select('*')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ quickReply: data });
}
