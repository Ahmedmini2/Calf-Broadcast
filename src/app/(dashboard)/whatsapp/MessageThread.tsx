'use client';

import { useEffect, useRef, useState } from 'react';
import { format, isToday, isYesterday } from 'date-fns';
import type { ConversationRow, MessageRow } from '@/types/db';
import { useRealtime } from '@/hooks/useRealtime';
import Composer from './Composer';
import { avatarColor } from '@/lib/utils';

interface Props {
  conversation: ConversationRow;
  onConversationChanged: () => void;
}

function dayLabel(d: Date) {
  if (isToday(d)) return 'Today';
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'EEE d MMM');
}

function StatusIcon({ status }: { status: MessageRow['status'] }) {
  const cls = 'inline-block ml-1 text-[11px]';
  if (status === 'failed') return <span className={`${cls} text-red-500`}>✗</span>;
  if (status === 'read') return <span className={`${cls} text-blue-500`}>✓✓</span>;
  if (status === 'delivered') return <span className={`${cls} text-gray-500`}>✓✓</span>;
  return <span className={`${cls} text-gray-400`}>✓</span>;
}

function MessageBubble({ m }: { m: MessageRow }) {
  const outbound = m.direction === 'outbound';
  return (
    <div className={`flex ${outbound ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`rounded-lg shadow-sm px-3 py-2 max-w-[70%] ${
          outbound ? 'bg-emerald-100' : 'bg-white'
        }`}
      >
        {m.media_url && m.media_type === 'image' && (
          <img
            src={m.media_url}
            alt=""
            className="rounded mb-1 max-w-[280px] max-h-[280px] object-cover"
          />
        )}
        {m.media_url && m.media_type === 'video' && (
          <video src={m.media_url} controls className="rounded mb-1 max-w-[320px]" />
        )}
        {m.media_url && m.media_type === 'audio' && (
          <audio src={m.media_url} controls className="mb-1" />
        )}
        {m.media_url && m.media_type === 'document' && (
          <a
            href={m.media_url}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 text-emerald-700 mb-1 underline"
          >
            <span>📄</span>
            <span className="truncate">{m.body ?? 'Document'}</span>
          </a>
        )}
        {!m.media_url && m.media_type && !m.body && (
          <span className="text-xs text-gray-400 italic">[loading {m.media_type}…]</span>
        )}
        {m.body && m.media_type !== 'document' && (
          <div className="whitespace-pre-wrap break-words text-sm">{m.body}</div>
        )}
        <div className="flex items-center justify-end mt-1">
          <span className="text-[10px] text-gray-500">{format(new Date(m.created_at), 'HH:mm')}</span>
          {outbound && <StatusIcon status={m.status} />}
        </div>
      </div>
    </div>
  );
}

export default function MessageThread({ conversation, onConversationChanged }: Props) {
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  async function loadMessages() {
    const res = await fetch(`/api/whatsapp/conversations/${conversation.id}?t=${Date.now()}`, {
      cache: 'no-store',
    });
    const json = await res.json();
    setMessages(json.messages ?? []);
    setLoading(false);
    onConversationChanged();
  }

  useEffect(() => {
    setLoading(true);
    loadMessages();
    const t = setInterval(loadMessages, 4_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation.id]);

  // When the conversation row's last_message_at moves forward, force-refresh the thread.
  // The parent list polls and pushes a fresh `conversation` prop down — this hook reacts
  // to that change so a new message can't sit in the list-pane unread by the open thread.
  useEffect(() => {
    loadMessages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation.last_message_at]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages]);

  useRealtime(`conversation-${conversation.id}`, 'whatsapp:new_message', (data: any) => {
    setMessages((prev) => {
      if (prev.find((m) => m.id === data.id)) return prev;
      return [...prev, data as MessageRow];
    });
  });
  useRealtime(`conversation-${conversation.id}`, 'whatsapp:media_ready', (data: any) => {
    setMessages((prev) => prev.map((m) => (m.id === data.messageId ? { ...m, media_url: data.mediaUrl } : m)));
  });
  useRealtime(`conversation-${conversation.id}`, 'whatsapp:status_update', (data: any) => {
    setMessages((prev) =>
      prev.map((m) => (m.whatsapp_msg_id === data.whatsappMsgId ? { ...m, status: data.status } : m))
    );
  });

  // Group by day
  const groups: { label: string; items: MessageRow[] }[] = [];
  let lastLabel = '';
  for (const m of messages) {
    const lbl = dayLabel(new Date(m.created_at));
    if (lbl !== lastLabel) {
      groups.push({ label: lbl, items: [m] });
      lastLabel = lbl;
    } else {
      groups[groups.length - 1].items.push(m);
    }
  }

  async function patchConversation(update: Record<string, unknown>) {
    await fetch(`/api/whatsapp/conversations/${conversation.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(update),
    });
    onConversationChanged();
  }

  return (
    <>
      <header className="h-14 border-b border-gray-200 bg-white px-4 flex items-center gap-3">
        <div
          className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-semibold"
          style={{ background: avatarColor(conversation.contact_phone) }}
        >
          {conversation.contact_name.charAt(0).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-medium truncate">{conversation.contact_name}</div>
          <div className="text-xs text-gray-500">{conversation.contact_phone}</div>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={conversation.status}
            onChange={(e) => patchConversation({ status: e.target.value })}
            className="text-xs border border-gray-300 rounded px-2 py-1"
          >
            <option value="OPEN">Open</option>
            <option value="RESOLVED">Resolved</option>
            <option value="BLOCKED">Blocked</option>
          </select>
        </div>
      </header>
      <div ref={scrollRef} className="flex-1 overflow-y-auto bg-wa-bg p-4 space-y-3">
        {loading ? (
          <div className="text-center text-gray-400">Loading messages…</div>
        ) : (
          groups.map((g) => (
            <div key={g.label} className="space-y-2">
              <div className="text-center my-2">
                <span className="bg-white text-xs text-gray-600 px-3 py-1 rounded-full shadow-sm">
                  {g.label}
                </span>
              </div>
              {g.items.map((m) => (
                <MessageBubble key={m.id} m={m} />
              ))}
            </div>
          ))
        )}
      </div>
      <Composer conversationId={conversation.id} onSent={loadMessages} />
    </>
  );
}
