'use client';

import { useEffect, useState } from 'react';
import type { BroadcastRow } from '@/types/db';

interface Props {
  onCreate: () => void;
  onOpen: (id: string) => void;
}

interface BroadcastListRow extends BroadcastRow {
  whatsapp_templates?: { name?: string } | null;
}

const STATUS_COLORS: Record<string, string> = {
  DRAFT: 'bg-gray-100 text-gray-700',
  SCHEDULED: 'bg-blue-100 text-blue-700',
  SENDING: 'bg-amber-100 text-amber-700',
  COMPLETED: 'bg-emerald-100 text-emerald-700',
  FAILED: 'bg-red-100 text-red-700',
  CANCELLED: 'bg-gray-200 text-gray-500',
};

export default function BroadcastList({ onCreate, onOpen }: Props) {
  const [rows, setRows] = useState<BroadcastListRow[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    const res = await fetch('/api/whatsapp/broadcasts');
    const j = await res.json();
    setRows(j.broadcasts ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
    const t = setInterval(load, 5_000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Broadcasts</h1>
        <button onClick={onCreate} className="bg-emerald-600 text-white rounded-md px-4 py-2 text-sm hover:bg-emerald-700">
          + New Broadcast
        </button>
      </div>
      {loading ? (
        <div className="text-gray-500">Loading…</div>
      ) : rows.length === 0 ? (
        <div className="bg-white rounded-lg p-12 text-center text-gray-500">
          No broadcasts yet. Click "New Broadcast" to create one.
        </div>
      ) : (
        <div className="grid gap-3">
          {rows.map((b) => {
            const progress = b.total_count
              ? Math.round(((b.sent_count + b.failed_count) / b.total_count) * 100)
              : 0;
            return (
              <button
                key={b.id}
                onClick={() => onOpen(b.id)}
                className="bg-white rounded-lg border border-gray-200 p-4 text-left hover:shadow-md transition"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold truncate">{b.name}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${STATUS_COLORS[b.status] ?? ''}`}>
                        {b.status}
                      </span>
                    </div>
                    <div className="text-xs text-gray-500 mt-0.5">
                      Template: {b.whatsapp_templates?.name ?? '—'}
                    </div>
                    {b.scheduled_at && (
                      <div className="text-xs text-blue-600 mt-0.5">
                        Scheduled: {new Date(b.scheduled_at).toLocaleString()}
                      </div>
                    )}
                  </div>
                  <div className="text-right text-sm shrink-0">
                    <div className="text-xs text-gray-500">{b.total_count} recipients</div>
                    <div className="flex gap-3 mt-1 text-xs">
                      <span className="text-gray-700">Sent {b.sent_count}</span>
                      <span className="text-blue-700">Del {b.delivered_count}</span>
                      <span className="text-emerald-700">Read {b.read_count}</span>
                      <span className="text-red-700">Fail {b.failed_count}</span>
                    </div>
                  </div>
                </div>
                <div className="mt-3 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-500" style={{ width: `${progress}%` }} />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
