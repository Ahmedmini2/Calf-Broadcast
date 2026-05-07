'use client';

import { useEffect, useState } from 'react';
import type { TemplateRow } from '@/types/db';
import TemplateBuilder from './TemplateBuilder';

const STATUS_COLORS: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-700',
  APPROVED: 'bg-emerald-100 text-emerald-700',
  REJECTED: 'bg-red-100 text-red-700',
  PAUSED: 'bg-gray-100 text-gray-600',
  DISABLED: 'bg-gray-200 text-gray-500',
};

export default function TemplatesManager() {
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [showBuilder, setShowBuilder] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    const res = await fetch('/api/whatsapp/templates');
    const j = await res.json();
    setTemplates(j.templates ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function sync() {
    setSyncing(true);
    try {
      const res = await fetch('/api/whatsapp/templates/sync', { method: 'POST' });
      const j = await res.json();
      if (!res.ok) {
        alert(`Sync failed: ${j.error}`);
        return;
      }
      await load();
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Templates</h1>
        <div className="flex gap-2">
          <button
            disabled={syncing}
            onClick={sync}
            className="bg-white border border-gray-300 rounded px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            {syncing ? 'Syncing…' : 'Sync from Meta'}
          </button>
          <button
            onClick={() => setShowBuilder(true)}
            className="bg-emerald-600 text-white rounded px-3 py-2 text-sm hover:bg-emerald-700"
          >
            + New Template
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-gray-500">Loading…</div>
      ) : templates.length === 0 ? (
        <div className="bg-white rounded-lg p-12 text-center text-gray-500">
          No templates yet. Sync from Meta or create a new one.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {templates.map((t) => (
            <div key={t.id} className="bg-white rounded-lg border border-gray-200 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium truncate">{t.name}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${STATUS_COLORS[t.status] ?? ''}`}>
                  {t.status}
                </span>
              </div>
              <div className="text-xs text-gray-500 mt-1">
                {t.language} · {t.category} · {t.variable_count} vars
                {t.header_type && ` · header ${t.header_type}`}
              </div>
              {t.header && <div className="text-xs font-medium mt-2">{t.header}</div>}
              <div className="text-sm text-gray-700 mt-2 whitespace-pre-wrap line-clamp-4">{t.body}</div>
              {t.footer && <div className="text-xs text-gray-500 mt-2 italic">{t.footer}</div>}
              {t.buttons && t.buttons.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {t.buttons.map((b, i) => (
                    <span
                      key={i}
                      className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-700"
                    >
                      {b.type === 'URL' ? '🔗 ' : b.type === 'PHONE_NUMBER' ? '📞 ' : '↩ '}
                      {b.text}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {showBuilder && (
        <TemplateBuilder
          onClose={() => setShowBuilder(false)}
          onCreated={() => {
            setShowBuilder(false);
            load();
          }}
        />
      )}
    </div>
  );
}
