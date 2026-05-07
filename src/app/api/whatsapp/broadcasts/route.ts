import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { newId, normalizePhone } from '@/lib/utils';
import { auth } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const supabase = getAdminClient();
  const { data, error } = await supabase
    .from('broadcasts')
    .select('*, whatsapp_templates(name, status)')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ broadcasts: data ?? [] });
}

interface CreateBody {
  name: string;
  templateId: string;
  templateVars?: Record<string, string>;
  recipients: { phone: string; contactName?: string }[];
  scheduledAt?: string;
}

export async function POST(req: NextRequest) {
  const session = await auth().catch(() => null);
  const supabase = getAdminClient();
  const body = (await req.json().catch(() => ({}))) as CreateBody;

  const name = String(body.name ?? '').trim();
  if (!name) return NextResponse.json({ error: 'name required' }, { status: 400 });
  if (!body.templateId) return NextResponse.json({ error: 'templateId required' }, { status: 400 });

  const { data: template } = await supabase
    .from('whatsapp_templates')
    .select('id, status, variable_count')
    .eq('id', body.templateId)
    .maybeSingle();
  if (!template) return NextResponse.json({ error: 'template not found' }, { status: 404 });
  if (template.status !== 'APPROVED') return NextResponse.json({ error: 'template not APPROVED' }, { status: 400 });

  const rawRecipients = Array.isArray(body.recipients) ? body.recipients : [];
  if (rawRecipients.length === 0) return NextResponse.json({ error: 'recipients required' }, { status: 400 });

  const seen = new Set<string>();
  const recipients: { phone: string; contactName: string | null }[] = [];
  for (const r of rawRecipients) {
    const phone = normalizePhone(r.phone);
    if (!phone || seen.has(phone)) continue;
    seen.add(phone);
    recipients.push({ phone, contactName: r.contactName ?? null });
  }
  if (recipients.length === 0) return NextResponse.json({ error: 'no valid recipients' }, { status: 400 });

  let scheduledAt: string | null = null;
  if (body.scheduledAt) {
    const dt = new Date(body.scheduledAt);
    if (Number.isNaN(dt.getTime())) return NextResponse.json({ error: 'invalid scheduledAt' }, { status: 400 });
    if (dt.getTime() < Date.now() + 30_000) {
      return NextResponse.json({ error: 'scheduledAt must be at least 30 seconds in the future' }, { status: 400 });
    }
    scheduledAt = dt.toISOString();
  }

  const id = newId('bcast');
  const status = scheduledAt ? 'SCHEDULED' : 'DRAFT';

  const { data: broadcast, error } = await supabase
    .from('broadcasts')
    .insert({
      id,
      name,
      template_id: body.templateId,
      template_vars: body.templateVars ?? {},
      status,
      total_count: recipients.length,
      scheduled_at: scheduledAt,
      created_by_id: session?.user?.id ?? null,
    })
    .select('*')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const recipientRows = recipients.map((r) => ({
    id: newId('rcpt'),
    broadcast_id: id,
    phone: r.phone,
    contact_name: r.contactName,
    status: 'PENDING' as const,
  }));

  // Insert in chunks of 500 to avoid payload limits
  for (let i = 0; i < recipientRows.length; i += 500) {
    const chunk = recipientRows.slice(i, i + 500);
    const { error: insErr } = await supabase.from('broadcast_recipients').insert(chunk);
    if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });
  }

  return NextResponse.json({ broadcast });
}
