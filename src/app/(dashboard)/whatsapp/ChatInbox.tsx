'use client';

import { useEffect, useMemo, useState } from 'react';
import ConversationList from './ConversationList';
import MessageThread from './MessageThread';
import type { ConversationRow } from '@/types/db';
import { useRealtime } from '@/hooks/useRealtime';

type Filter = 'all' | 'mine' | 'unread';

export default function ChatInbox() {
  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadConversations() {
    const params = new URLSearchParams();
    if (filter === 'unread') params.set('unreadOnly', '1');
    if (search) params.set('search', search);
    params.set('t', String(Date.now()));
    const res = await fetch(`/api/whatsapp/conversations?${params}`, { cache: 'no-store' });
    const json = await res.json();
    setConversations(json.conversations ?? []);
    setLoading(false);
  }

  useEffect(() => {
    loadConversations();
    const t = setInterval(loadConversations, 5_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, search]);

  useRealtime('whatsapp', 'whatsapp:conversation_updated', () => {
    loadConversations();
  });

  const filtered = useMemo(() => conversations, [conversations]);
  const active = activeId ? conversations.find((c) => c.id === activeId) ?? null : null;

  return (
    <div className="h-[calc(100vh-3.5rem)] flex bg-white">
      <aside className="w-96 border-r border-gray-200 flex flex-col">
        <div className="p-3 border-b border-gray-200 space-y-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or phone…"
            className="w-full px-3 py-2 rounded-md border border-gray-300 text-sm"
          />
          <div className="flex gap-1 text-xs">
            {(['all', 'mine', 'unread'] as Filter[]).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1 rounded-full ${
                  filter === f ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-700'
                }`}
              >
                {f === 'all' ? 'All' : f === 'mine' ? 'Mine' : 'Unread'}
              </button>
            ))}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="p-6 text-center text-gray-400 text-sm">Loading…</div>
          ) : filtered.length === 0 ? (
            <div className="p-6 text-center text-gray-400 text-sm">No conversations</div>
          ) : (
            <ConversationList
              conversations={filtered}
              activeId={activeId}
              onSelect={(id) => setActiveId(id)}
            />
          )}
        </div>
      </aside>
      <section className="flex-1 min-w-0 flex flex-col">
        {active ? (
          <MessageThread
            conversation={active}
            onConversationChanged={loadConversations}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-400">
            Select a conversation
          </div>
        )}
      </section>
    </div>
  );
}
