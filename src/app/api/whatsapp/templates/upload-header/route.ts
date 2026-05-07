import { NextRequest, NextResponse } from 'next/server';
import { uploadToBucket, extFromMime } from '@/lib/supabase/storage';
import { metaResumableUpload } from '@/lib/whatsapp/meta-upload';
import { newId } from '@/lib/utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const LIMITS = {
  IMAGE: { mimes: new Set(['image/jpeg', 'image/jpg', 'image/png']), max: 5 * 1024 * 1024 },
  VIDEO: { mimes: new Set(['video/mp4', 'video/3gpp']), max: 16 * 1024 * 1024 },
  DOCUMENT: { mimes: new Set(['application/pdf']), max: 100 * 1024 * 1024 },
};

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const file = form.get('file');
  const headerType = String(form.get('headerType') ?? '').toUpperCase() as keyof typeof LIMITS;
  if (!(file instanceof Blob)) return NextResponse.json({ error: 'file required' }, { status: 400 });
  if (!LIMITS[headerType]) return NextResponse.json({ error: 'invalid headerType' }, { status: 400 });

  const mime = file.type || 'application/octet-stream';
  const cfg = LIMITS[headerType];
  if (!cfg.mimes.has(mime)) return NextResponse.json({ error: `mime ${mime} not allowed for ${headerType}` }, { status: 400 });
  if (file.size > cfg.max) return NextResponse.json({ error: `file too large (max ${cfg.max} bytes)` }, { status: 400 });

  const buffer = await file.arrayBuffer();
  const ext = extFromMime(mime);
  const path = `headers/${newId('h').replace('h_', '')}.${ext}`;

  const [publicUrl, handle] = await Promise.all([
    uploadToBucket('whatsapp_media', path, buffer, mime),
    metaResumableUpload(buffer, mime),
  ]);

  return NextResponse.json({ headerMediaUrl: publicUrl, headerMediaHandle: handle });
}
