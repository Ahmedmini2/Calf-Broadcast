import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { createMetaTemplate } from '@/lib/whatsapp/client';
import { countTemplateVars, newId } from '@/lib/utils';
import type { TemplateButton } from '@/types/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const supabase = getAdminClient();
  const status = req.nextUrl.searchParams.get('status');
  let query = supabase.from('whatsapp_templates').select('*').order('created_at', { ascending: false });
  if (status) query = query.eq('status', status);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ templates: data ?? [] });
}

interface CreateBody {
  name: string;
  language?: string;
  category?: string;
  body: string;
  footer?: string;
  headerType?: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT';
  headerText?: string;
  headerMediaHandle?: string;
  headerMediaUrl?: string;
  buttons?: TemplateButton[];
}

function exampleVars(count: number): string[] {
  const out: string[] = [];
  for (let i = 1; i <= count; i++) out.push(`Sample${i}`);
  return out;
}

export async function POST(req: NextRequest) {
  const supabase = getAdminClient();
  const body = (await req.json().catch(() => ({}))) as CreateBody;

  const name = String(body.name ?? '').trim();
  const language = String(body.language ?? 'en');
  const category = String(body.category ?? 'MARKETING').toUpperCase();
  const tplBody = String(body.body ?? '').trim();
  if (!name || !/^[a-z0-9_]+$/.test(name)) {
    return NextResponse.json({ error: 'name must be lowercase_with_underscores' }, { status: 400 });
  }
  if (!tplBody) return NextResponse.json({ error: 'body required' }, { status: 400 });
  if (!['MARKETING', 'UTILITY', 'AUTHENTICATION'].includes(category)) {
    return NextResponse.json({ error: 'invalid category' }, { status: 400 });
  }

  const variableCount = countTemplateVars(tplBody);
  const headerType = body.headerType;
  const buttons = body.buttons ?? [];

  // Component build
  const components: unknown[] = [];

  if (headerType === 'TEXT' && body.headerText) {
    components.push({ type: 'HEADER', format: 'TEXT', text: body.headerText });
  } else if (headerType && headerType !== 'TEXT') {
    if (!body.headerMediaHandle) {
      return NextResponse.json({ error: 'headerMediaHandle required for media headers' }, { status: 400 });
    }
    components.push({
      type: 'HEADER',
      format: headerType,
      example: { header_handle: [body.headerMediaHandle] },
    });
  }

  const bodyComponent: Record<string, unknown> = { type: 'BODY', text: tplBody };
  if (variableCount > 0) {
    bodyComponent.example = { body_text: [exampleVars(variableCount)] };
  }
  components.push(bodyComponent);

  if (body.footer) {
    components.push({ type: 'FOOTER', text: body.footer });
  }

  if (buttons.length > 0) {
    const metaButtons = buttons.map((b) => {
      if (b.type === 'URL') {
        const out: Record<string, unknown> = { type: 'URL', text: b.text, url: b.url };
        if (b.url && /\{\{\d+\}\}/.test(b.url)) out.example = ['sample'];
        return out;
      }
      if (b.type === 'PHONE_NUMBER') {
        return { type: 'PHONE_NUMBER', text: b.text, phone_number: b.phone };
      }
      return { type: 'QUICK_REPLY', text: b.text };
    });
    components.push({ type: 'BUTTONS', buttons: metaButtons });
  }

  const metaResult = await createMetaTemplate({ name, language, category, components });
  if (metaResult.error) {
    return NextResponse.json({ error: metaResult.error.message }, { status: 502 });
  }

  const id = newId('tpl');
  const { data, error } = await supabase
    .from('whatsapp_templates')
    .insert({
      id,
      meta_id: metaResult.id ?? null,
      name,
      language,
      category,
      status: 'PENDING',
      body: tplBody,
      header: headerType === 'TEXT' ? body.headerText ?? null : null,
      header_type: headerType ?? null,
      header_media_url: body.headerMediaUrl ?? null,
      header_media_handle: body.headerMediaHandle ?? null,
      footer: body.footer ?? null,
      buttons: buttons.length > 0 ? buttons : null,
      variable_count: variableCount,
    })
    .select('*')
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ template: data });
}
