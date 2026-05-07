import Pusher from 'pusher';

let server: Pusher | null = null;
let warned = false;

function isConfigured(): boolean {
  return !!(
    process.env.PUSHER_APP_ID &&
    process.env.PUSHER_KEY &&
    process.env.PUSHER_SECRET &&
    process.env.PUSHER_CLUSTER
  );
}

export function getPusherServer(): Pusher | null {
  if (!isConfigured()) {
    if (!warned) {
      console.warn('[pusher] env vars missing — real-time disabled, UI will fall back to polling');
      warned = true;
    }
    return null;
  }
  if (!server) {
    server = new Pusher({
      appId: process.env.PUSHER_APP_ID!,
      key: process.env.PUSHER_KEY!,
      secret: process.env.PUSHER_SECRET!,
      cluster: process.env.PUSHER_CLUSTER!,
      useTLS: true,
    });
  }
  return server;
}

export async function triggerPusherEvent(channel: string, event: string, data: unknown) {
  const p = getPusherServer();
  if (!p) return;
  try {
    await p.trigger(channel, event, data);
  } catch (e) {
    console.warn('pusher', e);
  }
}
