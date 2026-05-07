import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { listMetaTemplates } from '@/lib/whatsapp/client';
import { newId } from '@/lib/utils';
import type { TemplateButton, TemplateStatus } from '@/types/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STATUS_MAP: Record<string, TemplateStatus> = {
  APPROVED: 'APPROVED',
  PENDING: 'PENDING',
  REJECTED: 'REJECTED',
  PAUSED: 'PAUSED',
  DISABLED: 'DISABLED',
};

export async function POST() {
  const supabase = getAdminClient();
  let metaList;
  try {
    metaList = await listMetaTemplates();
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'sync failed' }, { status: 502 });
  }

  let upserted = 0;
  for (const t of metaList.data ?? []) {
    const components = (t.components as any[]) ?? [];
    let bodyText = '';
    let header: string | null = null;
    let headerType: string | null = null;
    let footer: string | null = null;
    let buttons: TemplateButton[] | null = null;

    for (const c of components) {
      if (c.type === 'HEADER') {
        headerType = c.format ?? null;
        if (c.format === 'TEXT') header = c.text ?? null;
      } else if (c.type === 'BODY') {
        bodyText = c.text ?? '';
      } else if (c.type === 'FOOTER') {
        footer = c.text ?? null;
      } else if (c.type === 'BUTTONS') {
        buttons = (c.buttons as any[]).map((b) => {
          if (b.type === 'URL') return { type: 'URL', text: b.text, url: b.url };
          if (b.type === 'PHONE_NUMBER') return { type: 'PHONE_NUMBER', text: b.text, phone: b.phone_number };
          return { type: 'QUICK_REPLY', text: b.text };
        });
      }
    }

    const variableCount = (bodyText.match(/\{\{\d+\}\}/g) || []).length;
    const status: TemplateStatus = STATUS_MAP[String(t.status ?? '').toUpperCase()] ?? 'PENDING';

    const metaId = String(t.id);
    const name = String(t.name);
    const language = String(t.language ?? 'en');
    const category = String(t.category ?? 'MARKETING').toUpperCase();

    const { data: existing } = await supabase
      .from('whatsapp_templates')
      .select('id')
      .or(`meta_id.eq.${metaId},name.eq.${name}`)
      .maybeSingle();

    const row = {
      meta_id: metaId,
      name,
      language,
      category,
      status,
      body: bodyText,
      header,
      header_type: headerType,
      footer,
      buttons,
      variable_count: variableCount,
      updated_at: new Date().toISOString(),
    };

    if (existing) {
      await supabase.from('whatsapp_templates').update(row).eq('id', existing.id);
    } else {
      await supabase.from('whatsapp_templates').insert({ id: newId('tpl'), ...row });
    }
    upserted++;
  }

  return NextResponse.json({ upserted });
}
