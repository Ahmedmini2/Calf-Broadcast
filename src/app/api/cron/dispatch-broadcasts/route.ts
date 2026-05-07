import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function authorize(req: NextRequest): Promise<boolean> {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const authHeader = req.headers.get('authorization');
  if (authHeader === `Bearer ${secret}`) return true;
  const param = req.nextUrl.searchParams.get('secret');
  if (param && param === secret) return true;
  return false;
}

async function handle(req: NextRequest) {
  if (!(await authorize(req))) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const supabase = getAdminClient();
  const { data, error } = await supabase
    .from('broadcasts')
    .select('id')
    .eq('status', 'SCHEDULED')
    .lte('scheduled_at', new Date().toISOString())
    .order('scheduled_at', { ascending: true })
    .limit(20);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const ids = (data ?? []).map((r) => r.id);
  if (ids.length === 0) return NextResponse.json({ dispatched: 0 });

  const base = process.env.NEXT_PUBLIC_APP_URL ?? '';
  const cronSecret = process.env.CRON_SECRET ?? '';
  const promises = ids.map((id) =>
    fetch(`${base}/api/whatsapp/broadcasts/${id}/send`, {
      method: 'POST',
      headers: { 'x-cron-secret': cronSecret },
    }).catch((e) => ({ error: String(e) }))
  );
  await Promise.allSettled(promises);

  return NextResponse.json({ dispatched: ids.length, ids });
}

export async function GET(req: NextRequest) {
  return handle(req);
}
export async function POST(req: NextRequest) {
  return handle(req);
}
