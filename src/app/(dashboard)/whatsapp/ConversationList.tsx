'use client';

import { formatDistanceToNow } from 'date-fns';
import type { ConversationRow } from '@/types/db';
import { avatarColor } from '@/lib/utils';

interface Props {
  conversations: ConversationRow[];
  activeId: string | null;
  onSelect: (id: string) => void;
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() ?? '')
    .join('');
}

export default function ConversationList({ conversations, activeId, onSelect }: Props) {
  return (
    <ul className="divide-y divide-gray-100">
      {conversations.map((c) => {
        const isActive = c.id === activeId;
        const time = (() => {
          try {
            return formatDistanceToNow(new Date(c.last_message_at), { addSuffix: false });
          } catch {
            return '';
          }
        })();
        return (
          <li
            key={c.id}
            onClick={() => onSelect(c.id)}
            className={`px-3 py-3 cursor-pointer flex items-center gap-3 ${
              isActive ? 'bg-emerald-50' : 'hover:bg-gray-50'
            }`}
          >
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-semibold shrink-0"
              style={{ background: avatarColor(c.contact_phone) }}
            >
              {initials(c.contact_name || c.contact_phone)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium truncate">{c.contact_name || c.contact_phone}</span>
                <span className="text-[11px] text-gray-400 shrink-0">{time}</span>
              </div>
              <div className="flex items-center justify-between gap-2 mt-0.5">
                <span className="text-xs text-gray-500 truncate">{c.last_message ?? c.contact_phone}</span>
                {c.unread_count > 0 && (
                  <span className="bg-emerald-600 text-white text-[10px] px-1.5 py-0.5 rounded-full shrink-0">
                    {c.unread_count}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                    c.status === 'OPEN'
                      ? 'bg-blue-100 text-blue-700'
                      : c.status === 'RESOLVED'
                      ? 'bg-gray-100 text-gray-600'
                      : 'bg-red-100 text-red-700'
                  }`}
                >
                  {c.status}
                </span>
                <span className="text-[10px] text-gray-400">{c.contact_phone}</span>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
