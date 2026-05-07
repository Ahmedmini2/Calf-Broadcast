import { getAdminClient } from '@/lib/supabase/admin';

export interface Totals {
  broadcasts: number;
  recipients: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  pending: number;
  deliveryRate: number;
  readRate: number;
  failureRate: number;
}

export interface BroadcastsByStatus {
  DRAFT: number;
  SCHEDULED: number;
  SENDING: number;
  COMPLETED: number;
  FAILED: number;
  CANCELLED: number;
}

export interface ConversationStats {
  total: number;
  open: number;
  resolved: number;
  blocked: number;
  unread: number;
}

export interface RecentBroadcast {
  id: string;
  name: string;
  status: string;
  total_count: number;
  sent_count: number;
  delivered_count: number;
  read_count: number;
  failed_count: number;
  created_at: string;
  scheduled_at: string | null;
  template_name: string | null;
}

export interface FailureBreakdown {
  error: string;
  count: number;
}

export interface DashboardMetrics {
  totals: Totals;
  byStatus: BroadcastsByStatus;
  conversations: ConversationStats;
  recent: RecentBroadcast[];
  failures: FailureBreakdown[];
}

export async function fetchDashboardMetrics(): Promise<DashboardMetrics> {
  const supabase = getAdminClient();

  const [bRows, rRows, recentRows, convRows] = await Promise.all([
    supabase.from('broadcasts').select('status, total_count, sent_count, delivered_count, read_count, failed_count'),
    supabase.from('broadcast_recipients').select('status, error'),
    supabase
      .from('broadcasts')
      .select('id, name, status, total_count, sent_count, delivered_count, read_count, failed_count, created_at, scheduled_at, whatsapp_templates(name)')
      .order('created_at', { ascending: false })
      .limit(10),
    supabase.from('whatsapp_conversations').select('status, unread_count'),
  ]);

  const byStatus: BroadcastsByStatus = {
    DRAFT: 0,
    SCHEDULED: 0,
    SENDING: 0,
    COMPLETED: 0,
    FAILED: 0,
    CANCELLED: 0,
  };
  let totalRecipients = 0;
  let sumSent = 0;
  let sumDelivered = 0;
  let sumRead = 0;
  let sumFailed = 0;

  for (const b of bRows.data ?? []) {
    if (b.status in byStatus) byStatus[b.status as keyof BroadcastsByStatus]++;
    totalRecipients += b.total_count ?? 0;
    sumSent += b.sent_count ?? 0;
    sumDelivered += b.delivered_count ?? 0;
    sumRead += b.read_count ?? 0;
    sumFailed += b.failed_count ?? 0;
  }

  // Pending = total recipients minus everything that has been processed
  const pending = Math.max(0, totalRecipients - sumSent - sumFailed);

  const failureCounts = new Map<string, number>();
  for (const r of rRows.data ?? []) {
    if (r.status === 'FAILED' && r.error) {
      failureCounts.set(r.error, (failureCounts.get(r.error) ?? 0) + 1);
    }
  }
  const failures: FailureBreakdown[] = [...failureCounts.entries()]
    .map(([error, count]) => ({ error, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const conv: ConversationStats = { total: 0, open: 0, resolved: 0, blocked: 0, unread: 0 };
  for (const c of convRows.data ?? []) {
    conv.total++;
    if (c.status === 'OPEN') conv.open++;
    else if (c.status === 'RESOLVED') conv.resolved++;
    else if (c.status === 'BLOCKED') conv.blocked++;
    if ((c.unread_count ?? 0) > 0) conv.unread += c.unread_count;
  }

  const recent: RecentBroadcast[] = (recentRows.data ?? []).map((r: any) => ({
    id: r.id,
    name: r.name,
    status: r.status,
    total_count: r.total_count,
    sent_count: r.sent_count,
    delivered_count: r.delivered_count,
    read_count: r.read_count,
    failed_count: r.failed_count,
    created_at: r.created_at,
    scheduled_at: r.scheduled_at,
    template_name: r.whatsapp_templates?.name ?? null,
  }));

  const totals: Totals = {
    broadcasts: bRows.data?.length ?? 0,
    recipients: totalRecipients,
    sent: sumSent,
    delivered: sumDelivered,
    read: sumRead,
    failed: sumFailed,
    pending,
    deliveryRate: sumSent > 0 ? Math.round((sumDelivered / sumSent) * 100) : 0,
    readRate: sumDelivered > 0 ? Math.round((sumRead / sumDelivered) * 100) : 0,
    failureRate: totalRecipients > 0 ? Math.round((sumFailed / totalRecipients) * 100) : 0,
  };

  return { totals, byStatus, conversations: conv, recent, failures };
}
