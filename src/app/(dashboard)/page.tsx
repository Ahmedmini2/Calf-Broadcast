import Link from 'next/link';
import { fetchDashboardMetrics } from '@/lib/metrics';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const STATUS_COLORS: Record<string, string> = {
  DRAFT: 'bg-gray-100 text-gray-700',
  SCHEDULED: 'bg-blue-100 text-blue-700',
  SENDING: 'bg-amber-100 text-amber-700',
  COMPLETED: 'bg-emerald-100 text-emerald-700',
  FAILED: 'bg-red-100 text-red-700',
  CANCELLED: 'bg-gray-200 text-gray-500',
};

export default async function DashboardHome() {
  const m = await fetchDashboardMetrics();

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Overview</h1>
        <Link
          href="/broadcast"
          className="bg-emerald-600 text-white rounded-md px-4 py-2 text-sm hover:bg-emerald-700"
        >
          + New Broadcast
        </Link>
      </div>

      {/* Top stats */}
      <section>
        <h2 className="text-xs font-medium uppercase tracking-wide text-gray-500 mb-2">
          Performance across all broadcasts
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
          <Stat label="Broadcasts" value={m.totals.broadcasts} color="bg-white border border-gray-200" />
          <Stat label="Recipients" value={m.totals.recipients} color="bg-white border border-gray-200" />
          <Stat label="Sent" value={m.totals.sent} color="bg-blue-50 text-blue-900 border border-blue-100" />
          <Stat
            label="Delivered"
            value={m.totals.delivered}
            sub={`${m.totals.deliveryRate}% of sent`}
            color="bg-amber-50 text-amber-900 border border-amber-100"
          />
          <Stat
            label="Read"
            value={m.totals.read}
            sub={`${m.totals.readRate}% of delivered`}
            color="bg-emerald-50 text-emerald-900 border border-emerald-100"
          />
          <Stat
            label="Failed"
            value={m.totals.failed}
            sub={`${m.totals.failureRate}% of total`}
            color="bg-red-50 text-red-900 border border-red-100"
          />
          <Stat label="Pending" value={m.totals.pending} color="bg-gray-50 text-gray-700 border border-gray-200" />
        </div>
      </section>

      {/* Funnel */}
      {m.totals.recipients > 0 && (
        <section>
          <h2 className="text-xs font-medium uppercase tracking-wide text-gray-500 mb-2">Funnel</h2>
          <FunnelBar totals={m.totals} />
        </section>
      )}

      {/* By status + Conversations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section>
          <h2 className="text-xs font-medium uppercase tracking-wide text-gray-500 mb-2">
            Broadcasts by status
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {(['DRAFT', 'SCHEDULED', 'SENDING', 'COMPLETED', 'FAILED', 'CANCELLED'] as const).map((s) => (
              <div
                key={s}
                className={`rounded-lg p-3 ${STATUS_COLORS[s]} border border-current/10`}
              >
                <div className="text-[10px] uppercase tracking-wide opacity-70">{s}</div>
                <div className="text-xl font-semibold">{m.byStatus[s]}</div>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-xs font-medium uppercase tracking-wide text-gray-500 mb-2">
            Conversations
          </h2>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Total" value={m.conversations.total} color="bg-white border border-gray-200" />
            <Stat label="Unread" value={m.conversations.unread} color="bg-emerald-50 text-emerald-900 border border-emerald-100" />
            <Stat label="Open" value={m.conversations.open} color="bg-blue-50 text-blue-900 border border-blue-100" />
            <Stat label="Resolved" value={m.conversations.resolved} color="bg-gray-50 text-gray-700 border border-gray-200" />
          </div>
          <Link href="/whatsapp" className="text-xs text-emerald-700 hover:underline mt-2 inline-block">
            Open inbox →
          </Link>
        </section>
      </div>

      {/* Recent broadcasts */}
      <section>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xs font-medium uppercase tracking-wide text-gray-500">
            Recent broadcasts
          </h2>
          <Link href="/broadcast" className="text-xs text-emerald-700 hover:underline">
            View all →
          </Link>
        </div>
        {m.recent.length === 0 ? (
          <div className="bg-white border border-gray-200 rounded-lg p-8 text-center text-gray-500 text-sm">
            No broadcasts yet.
          </div>
        ) : (
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="text-left px-3 py-2">Name</th>
                  <th className="text-left px-3 py-2">Template</th>
                  <th className="text-left px-3 py-2">Status</th>
                  <th className="text-right px-3 py-2">Total</th>
                  <th className="text-right px-3 py-2">Sent</th>
                  <th className="text-right px-3 py-2">Delivered</th>
                  <th className="text-right px-3 py-2">Read</th>
                  <th className="text-right px-3 py-2">Failed</th>
                  <th className="text-left px-3 py-2">Progress</th>
                </tr>
              </thead>
              <tbody>
                {m.recent.map((b) => {
                  const progress =
                    b.total_count > 0
                      ? Math.round(((b.sent_count + b.failed_count) / b.total_count) * 100)
                      : 0;
                  return (
                    <tr key={b.id} className="border-t border-gray-100">
                      <td className="px-3 py-2">
                        <Link href={`/broadcast`} className="font-medium hover:text-emerald-700">
                          {b.name}
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-xs text-gray-500">{b.template_name ?? '—'}</td>
                      <td className="px-3 py-2">
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${STATUS_COLORS[b.status] ?? ''}`}>
                          {b.status}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right">{b.total_count}</td>
                      <td className="px-3 py-2 text-right text-blue-700">{b.sent_count}</td>
                      <td className="px-3 py-2 text-right text-amber-700">{b.delivered_count}</td>
                      <td className="px-3 py-2 text-right text-emerald-700">{b.read_count}</td>
                      <td className="px-3 py-2 text-right text-red-700">{b.failed_count}</td>
                      <td className="px-3 py-2 w-32">
                        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-500" style={{ width: `${progress}%` }} />
                        </div>
                        <div className="text-[10px] text-gray-500 mt-0.5">{progress}%</div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Failure breakdown */}
      {m.failures.length > 0 && (
        <section>
          <h2 className="text-xs font-medium uppercase tracking-wide text-gray-500 mb-2">
            Top failure reasons
          </h2>
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="text-left px-3 py-2">Error</th>
                  <th className="text-right px-3 py-2">Count</th>
                </tr>
              </thead>
              <tbody>
                {m.failures.map((f, i) => (
                  <tr key={i} className="border-t border-gray-100">
                    <td className="px-3 py-2 text-xs text-red-700 break-all">{f.error}</td>
                    <td className="px-3 py-2 text-right font-medium">{f.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  color,
}: {
  label: string;
  value: number;
  sub?: string;
  color: string;
}) {
  return (
    <div className={`rounded-lg p-3 ${color}`}>
      <div className="text-[10px] uppercase tracking-wide opacity-70">{label}</div>
      <div className="text-2xl font-semibold">{value.toLocaleString()}</div>
      {sub && <div className="text-[10px] opacity-60 mt-0.5">{sub}</div>}
    </div>
  );
}

function FunnelBar({
  totals,
}: {
  totals: { recipients: number; sent: number; delivered: number; read: number; failed: number };
}) {
  const max = Math.max(totals.recipients, 1);
  const rows: { label: string; value: number; color: string }[] = [
    { label: 'Recipients', value: totals.recipients, color: 'bg-gray-400' },
    { label: 'Sent', value: totals.sent, color: 'bg-blue-500' },
    { label: 'Delivered', value: totals.delivered, color: 'bg-amber-500' },
    { label: 'Read', value: totals.read, color: 'bg-emerald-500' },
    { label: 'Failed', value: totals.failed, color: 'bg-red-500' },
  ];
  return (
    <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-2">
      {rows.map((r) => {
        const pct = Math.round((r.value / max) * 100);
        return (
          <div key={r.label} className="flex items-center gap-3 text-sm">
            <span className="w-24 text-gray-600 text-xs">{r.label}</span>
            <div className="flex-1 h-6 bg-gray-100 rounded overflow-hidden relative">
              <div className={`h-full ${r.color}`} style={{ width: `${pct}%` }} />
              <span className="absolute inset-0 flex items-center px-2 text-xs font-medium text-gray-900">
                {r.value.toLocaleString()} <span className="text-gray-500 ml-1">({pct}%)</span>
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
