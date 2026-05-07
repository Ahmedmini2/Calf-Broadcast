import type { TemplateRow } from '@/types/db';

interface BuildArgs {
  template: TemplateRow;
  variables: Record<string, string>;
}

interface BuildResult {
  components: unknown[];
  renderedBody: string;
}

/**
 * Build send-time WhatsApp template components per spec §6.6.
 * - Header: included only when header_type ∈ {IMAGE,VIDEO,DOCUMENT} and header_media_url is set.
 * - Body: one text param per {{N}} in order.
 * - URL buttons containing {{N}}: emit per-button param object with index = button index.
 * - QUICK_REPLY / PHONE_NUMBER buttons: no send-time params.
 */
export function buildTemplateComponents({ template, variables }: BuildArgs): BuildResult {
  const components: unknown[] = [];

  if (template.header_type && template.header_type !== 'TEXT' && template.header_media_url) {
    const fmt = template.header_type.toLowerCase();
    let param: unknown;
    if (fmt === 'image') param = { type: 'image', image: { link: template.header_media_url } };
    else if (fmt === 'video') param = { type: 'video', video: { link: template.header_media_url } };
    else if (fmt === 'document') param = { type: 'document', document: { link: template.header_media_url, filename: 'document' } };
    if (param) components.push({ type: 'header', parameters: [param] });
  }

  const matches = template.body.match(/\{\{(\d+)\}\}/g) ?? [];
  const seen = new Set<string>();
  const orderedKeys: string[] = [];
  for (const m of matches) {
    const k = m.replace(/[^0-9]/g, '');
    if (!seen.has(k)) {
      seen.add(k);
      orderedKeys.push(k);
    }
  }
  if (orderedKeys.length > 0) {
    components.push({
      type: 'body',
      parameters: orderedKeys.map((k) => ({ type: 'text', text: variables[k] ?? '' })),
    });
  }

  if (Array.isArray(template.buttons)) {
    template.buttons.forEach((btn, idx) => {
      if (btn.type === 'URL' && btn.url && /\{\{\d+\}\}/.test(btn.url)) {
        const m = btn.url.match(/\{\{(\d+)\}\}/);
        const k = m ? m[1] : '1';
        components.push({
          type: 'button',
          sub_type: 'url',
          index: String(idx),
          parameters: [{ type: 'text', text: variables[k] ?? '' }],
        });
      }
    });
  }

  const renderedBody = template.body.replace(/\{\{(\d+)\}\}/g, (_m, idx) => variables[idx] ?? `{{${idx}}}`);

  return { components, renderedBody };
}
