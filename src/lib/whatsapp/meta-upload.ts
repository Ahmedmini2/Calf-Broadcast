const GRAPH = 'https://graph.facebook.com/v19.0';

function token() {
  const t = process.env.WHATSAPP_TOKEN;
  if (!t) throw new Error('Missing WHATSAPP_TOKEN');
  return t;
}

function appId() {
  const id = process.env.WHATSAPP_APP_ID;
  if (!id) throw new Error('Missing WHATSAPP_APP_ID');
  return id;
}

export async function metaResumableUpload(buffer: ArrayBuffer, mime: string): Promise<string> {
  const fileLength = buffer.byteLength;

  const startUrl = `${GRAPH}/${appId()}/uploads?file_length=${fileLength}&file_type=${encodeURIComponent(mime)}&access_token=${encodeURIComponent(token())}`;
  const startRes = await fetch(startUrl, { method: 'POST' });
  if (!startRes.ok) {
    const t = await startRes.text();
    throw new Error(`resumable session start failed: ${startRes.status} ${t}`);
  }
  const startJson = (await startRes.json()) as { id?: string };
  const session = startJson.id;
  if (!session) throw new Error('no upload session id');

  const uploadRes = await fetch(`${GRAPH}/${session}`, {
    method: 'POST',
    headers: {
      Authorization: `OAuth ${token()}`,
      file_offset: '0',
      'Content-Type': mime,
    },
    body: Buffer.from(buffer),
  });
  if (!uploadRes.ok) {
    const t = await uploadRes.text();
    throw new Error(`resumable upload failed: ${uploadRes.status} ${t}`);
  }
  const uploadJson = (await uploadRes.json()) as { h?: string };
  if (!uploadJson.h) throw new Error('no header_handle returned');
  return uploadJson.h;
}
