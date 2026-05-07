const GRAPH = 'https://graph.facebook.com/v19.0';

function token() {
  const t = process.env.WHATSAPP_TOKEN;
  if (!t) throw new Error('Missing WHATSAPP_TOKEN');
  return t;
}

function phoneNumberId() {
  const id = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!id) throw new Error('Missing WHATSAPP_PHONE_NUMBER_ID');
  return id;
}

export interface SendResult {
  messages?: { id: string }[];
  error?: { message: string; code?: number; error_subcode?: number };
}

export async function sendMessage(payload: Record<string, unknown>): Promise<SendResult> {
  const res = await fetch(`${GRAPH}/${phoneNumberId()}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = (json.error as Record<string, unknown> | undefined) ?? {};
    return { error: { message: String(err.message ?? `HTTP ${res.status}`), code: Number(err.code ?? 0), error_subcode: Number(err.error_subcode ?? 0) } };
  }
  return json as SendResult;
}

export interface MediaMeta {
  url: string;
  mime_type: string;
  file_size?: number;
  id: string;
}

export async function getMediaMeta(mediaId: string): Promise<MediaMeta> {
  const res = await fetch(`${GRAPH}/${mediaId}`, {
    headers: { Authorization: `Bearer ${token()}` },
  });
  if (!res.ok) throw new Error(`getMediaMeta failed: ${res.status}`);
  return (await res.json()) as MediaMeta;
}

export async function getMediaBytes(url: string): Promise<{ buffer: ArrayBuffer; mime: string }> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token()}` } });
  if (!res.ok) throw new Error(`media download failed: ${res.status}`);
  const buffer = await res.arrayBuffer();
  const mime = res.headers.get('content-type') ?? 'application/octet-stream';
  return { buffer, mime };
}

export interface CreateTemplateBody {
  name: string;
  language: string;
  category: string;
  components: unknown[];
}

export async function createMetaTemplate(body: CreateTemplateBody): Promise<{ id?: string; error?: { message: string } }> {
  const waba = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
  if (!waba) throw new Error('Missing WHATSAPP_BUSINESS_ACCOUNT_ID');
  const res = await fetch(`${GRAPH}/${waba}/message_templates`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = (json.error as Record<string, unknown> | undefined) ?? {};
    return { error: { message: String(err.message ?? `HTTP ${res.status}`) } };
  }
  return json as { id?: string };
}

export async function listMetaTemplates(): Promise<{ data: Record<string, unknown>[] }> {
  const waba = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
  if (!waba) throw new Error('Missing WHATSAPP_BUSINESS_ACCOUNT_ID');
  const res = await fetch(`${GRAPH}/${waba}/message_templates?limit=100`, {
    headers: { Authorization: `Bearer ${token()}` },
  });
  if (!res.ok) throw new Error(`listMetaTemplates failed: ${res.status}`);
  return (await res.json()) as { data: Record<string, unknown>[] };
}
