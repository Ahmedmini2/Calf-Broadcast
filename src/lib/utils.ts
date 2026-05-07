import { v4 as uuidv4 } from 'uuid';

export function newId(prefix: string): string {
  return `${prefix}_${uuidv4().replace(/-/g, '').slice(0, 20)}`;
}

/** Normalise to E.164: leading '+' followed by digits. */
export function normalizePhone(raw: string): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  const digits = trimmed.replace(/[^\d]/g, '');
  if (digits.length < 7) return null;
  return `+${digits}`;
}

/** Webhook 'from' is digits only (no +). */
export function digitsToE164(digits: string): string {
  const clean = String(digits).replace(/[^\d]/g, '');
  return `+${clean}`;
}

export function countTemplateVars(body: string): number {
  const matches = body.match(/\{\{\d+\}\}/g);
  if (!matches) return 0;
  const indices = new Set(matches.map((m) => parseInt(m.replace(/[^0-9]/g, ''), 10)));
  return indices.size;
}

export function renderTemplate(body: string, vars: Record<string, string>): string {
  return body.replace(/\{\{(\d+)\}\}/g, (_m, idx) => vars[idx] ?? `{{${idx}}}`);
}

export function truncate(text: string, max: number): string {
  if (!text) return text;
  return text.length > max ? text.slice(0, max) : text;
}

export function avatarColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  const hue = Math.abs(h) % 360;
  return `hsl(${hue}, 60%, 55%)`;
}
