'use client';

import { useEffect } from 'react';
import Pusher from 'pusher-js';

let client: Pusher | null = null;

function getPusherClient(): Pusher | null {
  if (typeof window === 'undefined') return null;
  const key = process.env.NEXT_PUBLIC_PUSHER_KEY;
  const cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
  if (!key || !cluster) return null;
  if (!client) client = new Pusher(key, { cluster });
  return client;
}

export function useRealtime(channel: string | null, event: string, onEvent: (data: any) => void) {
  useEffect(() => {
    if (!channel) return;
    const p = getPusherClient();
    if (!p) return;
    const ch = p.subscribe(channel);
    ch.bind(event, onEvent);
    return () => {
      ch.unbind(event, onEvent);
      p.unsubscribe(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel, event]);
}
