'use client';

import { useEffect, useState } from 'react';
import type { BroadcastRow, BroadcastRecipientRow } from '@/types/db';

interface Props {
  id: string;
  onBack: () => void;
}

type Filter = 'ALL' | 'PENDING' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';

const STATUS_COLORS: Record<string, string> = {
  PENDING: 'text-gray-500',
  SENT: 'text-blue-600',
  DELIVERED: 'text-amber-600',
  READ: 'text-emerald-600',
  FAILED: 'text-red-600',
};

export default function BroadcastDetail({ id, onBack }: Props) {
  const [broadcast, setBroadcast] = useState<BroadcastRow | null>(null);
  const [recipients, setRecipients] = useState<BroadcastRecipientRow[]>([]);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  async function load() {
    const res = await fetch(`/api/whatsapp/broadcasts/${id}`);
    const j = await res.json();
    setBroadcast(j.broadcast ?? null);
    setRecipients(j.recipients ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, [id]);

  useEffect(() => {
    if (!broadcast) return;
    if (broadcast.status !== 'SENDING') return;
    const t = setInterval(load, 3_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [broadcast?.status]);

  async function startSend() {
    if (!broadcast) return;
    if (!confirm(`Send "${broadcast.name}" to ${broadcast.total_count} recipients?`)) return;
    setSending(true);
    try {
      const res = await fetch(`/api/whatsapp/broadcasts/${id}/send`, { method: 'POST' });
      if (!res.ok && res.status !== 202) {
        const j = await res.json().catch(() => ({}));
        alert(`Send failed: ${j.error ?? res.statusText}`);
        return;
      }
      await load();
    } finally {
      setSending(false);
    }
  }

  async function deleteBroadcast() {
    if (!broadcast) return;
    if (!confirm(`Delete broadcast "${broadcast.name}"?`)) return;
    const res = await fetch(`/api/whatsapp/broadcasts/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      alert(`Delete failed: ${j.error ?? res.statusText}`);
      return;
    }
    onBack();
  }

  if (loading) return <div className="text-gray-500">Loading…</div>;
  if (!broadcast) return <div className="text-red-600">Not found</div>;

  const filtered = filter === 'ALL' ? recipients : recipients.filter((r) => r.status === filter);
  const progress = broadcast.total_count
    ? Math.round(((broadcast.sent_count + broadcast.failed_count) / broadcast.total_count) * 100)
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <button onClick={onBack} className="text-xs text-emerald-700 mb-1">
            ← Broadcasts
          </button>
          <h1 className="text-2xl font-semibold">{broadcast.name}</h1>
          <div className="text-sm text-gray-500 mt-1">
            Status: <span className="font-medium">{broadcast.status}</span>
            {broadcast.scheduled_at && ` · Scheduled: ${new Date(broadcast.scheduled_at).toLocaleString()}`}
          </div>
        </div>
        <div className="flex gap-2">
          {(broadcast.status === 'DRAFT' || broadcast.status === 'SCHEDULED') && (
            <button
              disabled={sending}
              onClick={startSend}
              className="bg-emerald-600 text-white rounded px-4 py-2 text-sm disabled:opacity-50"
            >
              {sending ? 'Starting…' : 'Send now'}
            </button>
          )}
          {broadcast.status !== 'SENDING' && (
            <button onClick={deleteBroadcast} className="bg-white border border-red-200 text-red-700 rounded px-4 py-2 text-sm">
              Delete
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Stat label="Total" value={broadcast.total_count} color="bg-gray-100 text-gray-700" />
        <Stat label="Sent" value={broadcast.sent_count} color="bg-blue-100 text-blue-700" />
        <Stat label="Delivered" value={broadcast.delivered_count} color="bg-amber-100 text-amber-700" />
        <Stat label="Read" value={broadcast.read_count} color="bg-emerald-100 text-emerald-700" />
        <Stat label="Failed" value={broadcast.failed_count} color="bg-red-100 text-red-700" />
      </div>

      {broadcast.status === 'SENDING' && (
        <div>
          <div className="text-xs text-gray-500 mb-1">Progress {progress}%</div>
          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}

      <div>
        <div className="flex flex-wrap gap-1 mb-3 text-xs">
          {(['ALL', 'PENDING', 'SENT', 'DELIVERED', 'READ', 'FAILED'] as Filter[]).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1 rounded-full ${
                filter === f ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-700'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="text-left px-3 py-2">Phone</th>
                <th className="text-left px-3 py-2">Name</th>
                <th className="text-left px-3 py-2">Status</th>
                <th className="text-left px-3 py-2">Sent At</th>
                <th className="text-left px-3 py-2">Error</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className="border-t border-gray-100">
                  <td className="px-3 py-1.5 font-mono text-xs">{r.phone}</td>
                  <td className="px-3 py-1.5">{r.contact_name ?? ''}</td>
                  <td className={`px-3 py-1.5 font-medium ${STATUS_COLORS[r.status] ?? ''}`}>{r.status}</td>
                  <td className="px-3 py-1.5 text-xs text-gray-500">
                    {r.sent_at ? new Date(r.sent_at).toLocaleString() : ''}
                  </td>
                  <td className="px-3 py-1.5 text-xs text-red-600 truncate max-w-[200px]">{r.error ?? ''}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-gray-400 text-sm">
                    No recipients
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className={`rounded-lg p-3 ${color}`}>
      <div className="text-xs">{label}</div>
      <div className="text-xl font-semibold">{value}</div>
    </div>
  );
}
