'use client';

import { useEffect, useRef, useState } from 'react';
import type { TemplateRow, QuickReplyRow } from '@/types/db';

interface Props {
  conversationId: string;
  onSent: () => void;
}

export default function Composer({ conversationId, onSent }: Props) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showQuick, setShowQuick] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 160) + 'px';
  }, [text]);

  async function sendText() {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      const res = await fetch(`/api/whatsapp/conversations/${conversationId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: trimmed }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(`Send failed: ${err.error ?? res.statusText}`);
        return;
      }
      setText('');
      onSent();
    } finally {
      setSending(false);
    }
  }

  async function sendFile(file: File, caption?: string) {
    if (!file) return;
    setSending(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (caption) fd.append('caption', caption);
      const res = await fetch(`/api/whatsapp/conversations/${conversationId}/messages/media`, {
        method: 'POST',
        body: fd,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(`Send failed: ${err.error ?? res.statusText}`);
        return;
      }
      onSent();
    } finally {
      setSending(false);
    }
  }

  function onKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendText();
    }
  }

  return (
    <>
      <div className="border-t border-gray-200 bg-white p-3">
        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="p-2 text-gray-500 hover:text-emerald-600"
            title="Attach"
          >
            📎
          </button>
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) sendFile(f, text.trim() || undefined);
              e.target.value = '';
              setText('');
            }}
          />
          <button
            type="button"
            onClick={() => setShowQuick(true)}
            className="p-2 text-gray-500 hover:text-emerald-600 text-sm"
            title="Quick replies"
          >
            ⚡
          </button>
          <button
            type="button"
            onClick={() => setShowTemplates(true)}
            className="p-2 text-gray-500 hover:text-emerald-600 text-sm"
            title="Send template"
          >
            📋
          </button>
          <textarea
            ref={taRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
            placeholder="Type a message"
            rows={1}
            className="flex-1 resize-none rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
          <button
            type="button"
            onClick={sendText}
            disabled={sending || !text.trim()}
            className="bg-emerald-600 text-white rounded-full w-10 h-10 disabled:opacity-50"
          >
            ➤
          </button>
        </div>
      </div>
      {showQuick && (
        <QuickReplyModal
          onClose={() => setShowQuick(false)}
          onPick={(t) => {
            setText((prev) => (prev ? prev + ' ' + t : t));
            setShowQuick(false);
          }}
        />
      )}
      {showTemplates && (
        <TemplateModal
          conversationId={conversationId}
          onClose={() => setShowTemplates(false)}
          onSent={() => {
            setShowTemplates(false);
            onSent();
          }}
        />
      )}
    </>
  );
}

function QuickReplyModal({ onClose, onPick }: { onClose: () => void; onPick: (t: string) => void }) {
  const [items, setItems] = useState<QuickReplyRow[]>([]);
  const [shortcut, setShortcut] = useState('');
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const j = await fetch('/api/whatsapp/quick-replies').then((r) => r.json());
    setItems(j.quickReplies ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  async function add() {
    setError(null);
    const sc = shortcut.trim();
    const tx = text.trim();
    if (!sc || !tx) {
      setError('Both shortcut and text are required');
      return;
    }
    setAdding(true);
    try {
      const res = await fetch('/api/whatsapp/quick-replies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shortcut: sc, text: tx }),
      });
      const j = await res.json();
      if (!res.ok) {
        setError(j.error ?? 'Failed to add');
        return;
      }
      setShortcut('');
      setText('');
      await load();
    } finally {
      setAdding(false);
    }
  }

  async function remove(id: string) {
    if (!confirm('Delete this quick reply?')) return;
    const res = await fetch(`/api/whatsapp/quick-replies/${id}`, { method: 'DELETE' });
    if (res.ok) await load();
  }

  return (
    <Modal title="Quick Replies" onClose={onClose}>
      <div className="border border-gray-200 rounded-lg p-3 mb-3 space-y-2 bg-gray-50">
        <div className="text-xs font-medium text-gray-700">Add new</div>
        <input
          value={shortcut}
          onChange={(e) => setShortcut(e.target.value.replace(/\s+/g, '').toLowerCase())}
          placeholder="shortcut (e.g. greet)"
          className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm font-mono"
          maxLength={32}
        />
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Message text"
          rows={2}
          className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm resize-none"
          maxLength={1024}
        />
        {error && <div className="text-xs text-red-600">{error}</div>}
        <button
          disabled={adding || !shortcut.trim() || !text.trim()}
          onClick={add}
          className="w-full bg-emerald-600 text-white rounded py-1.5 text-sm disabled:opacity-50"
        >
          {adding ? 'Adding…' : 'Add quick reply'}
        </button>
      </div>

      {items.length === 0 ? (
        <div className="text-sm text-gray-500 text-center py-4">No quick replies yet.</div>
      ) : (
        <ul className="divide-y divide-gray-100 max-h-72 overflow-y-auto">
          {items.map((q) => (
            <li key={q.id} className="py-2 px-2 flex items-center gap-2 hover:bg-gray-50 rounded">
              <button onClick={() => onPick(q.text)} className="flex-1 text-left min-w-0">
                <div className="font-medium text-sm font-mono">/{q.shortcut}</div>
                <div className="text-xs text-gray-600 truncate">{q.text}</div>
              </button>
              <button
                onClick={() => remove(q.id)}
                className="text-xs text-red-600 hover:bg-red-50 px-2 py-1 rounded shrink-0"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

function TemplateModal({
  conversationId,
  onClose,
  onSent,
}: {
  conversationId: string;
  onClose: () => void;
  onSent: () => void;
}) {
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [selected, setSelected] = useState<TemplateRow | null>(null);
  const [vars, setVars] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);

  useEffect(() => {
    fetch('/api/whatsapp/templates?status=APPROVED')
      .then((r) => r.json())
      .then((j) => setTemplates(j.templates ?? []));
  }, []);

  const preview = selected
    ? selected.body.replace(/\{\{(\d+)\}\}/g, (_m, k) => vars[k] ?? `{{${k}}}`)
    : '';

  async function sendTemplate() {
    if (!selected) return;
    setSending(true);
    try {
      const res = await fetch(`/api/whatsapp/conversations/${conversationId}/messages/template`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateId: selected.id, variables: vars }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        alert(`Send failed: ${j.error ?? res.statusText}`);
        return;
      }
      onSent();
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal title="Send Template" onClose={onClose}>
      {!selected ? (
        <div className="space-y-2 max-h-[60vh] overflow-y-auto">
          {templates.length === 0 && (
            <div className="text-sm text-gray-500">No APPROVED templates available.</div>
          )}
          {templates.map((t) => (
            <button
              key={t.id}
              onClick={() => setSelected(t)}
              className="w-full text-left p-3 border border-gray-200 rounded hover:border-emerald-500"
            >
              <div className="font-medium text-sm">{t.name}</div>
              <div className="text-xs text-gray-500">{t.language} · {t.category} · {t.variable_count} vars</div>
              <div className="text-xs text-gray-700 mt-1 line-clamp-2">{t.body}</div>
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <button onClick={() => setSelected(null)} className="text-xs text-emerald-700">
              ← Back
            </button>
          </div>
          <div className="space-y-2">
            {Array.from({ length: selected.variable_count }).map((_, i) => {
              const k = String(i + 1);
              return (
                <input
                  key={k}
                  value={vars[k] ?? ''}
                  onChange={(e) => setVars((p) => ({ ...p, [k]: e.target.value }))}
                  placeholder={`Variable {{${k}}}`}
                  className="w-full px-3 py-2 border border-gray-300 rounded text-sm"
                />
              );
            })}
          </div>
          <div className="bg-emerald-50 p-3 rounded text-sm whitespace-pre-wrap">{preview}</div>
          <button
            disabled={sending}
            onClick={sendTemplate}
            className="w-full bg-emerald-600 text-white rounded py-2 disabled:opacity-50"
          >
            {sending ? 'Sending…' : 'Send'}
          </button>
        </div>
      )}
    </Modal>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold">{title}</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-900">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
