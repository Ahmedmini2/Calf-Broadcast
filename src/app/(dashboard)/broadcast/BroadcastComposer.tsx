'use client';

import { useEffect, useMemo, useState } from 'react';
import Papa from 'papaparse';
import type { TemplateRow } from '@/types/db';
import { normalizePhone } from '@/lib/utils';

interface Props {
  onCancel: () => void;
  onCreated: (id: string) => void;
}

interface Recipient {
  phone: string;
  contactName?: string;
}

export default function BroadcastComposer({ onCancel, onCreated }: Props) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [vars, setVars] = useState<Record<string, string>>({});
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [scheduledAt, setScheduledAt] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch('/api/whatsapp/templates?status=APPROVED')
      .then((r) => r.json())
      .then((j) => setTemplates(j.templates ?? []));
  }, []);

  const template = useMemo(() => templates.find((t) => t.id === templateId) ?? null, [templates, templateId]);
  const preview = template
    ? template.body.replace(/\{\{(\d+)\}\}/g, (_m, k) => vars[k] ?? `{{${k}}}`)
    : '';

  function parseCsv(file: File) {
    Papa.parse(file, {
      header: false,
      skipEmptyLines: true,
      complete: (res) => {
        const rows = res.data as string[][];
        const seen = new Set<string>();
        const out: Recipient[] = [];
        for (const row of rows) {
          if (!row.length) continue;
          const phoneRaw = row[0];
          const nameRaw = row[1];
          const phone = normalizePhone(phoneRaw);
          if (!phone) continue;
          // Skip likely header rows
          if (out.length === 0 && /[a-z]/i.test(phoneRaw) && !/\d/.test(phoneRaw)) continue;
          if (seen.has(phone)) continue;
          seen.add(phone);
          out.push({ phone, contactName: nameRaw?.trim() || undefined });
        }
        setRecipients(out);
      },
    });
  }

  function addManual(phoneRaw: string, nameRaw: string) {
    const phone = normalizePhone(phoneRaw);
    if (!phone) return;
    setRecipients((prev) => {
      if (prev.some((r) => r.phone === phone)) return prev;
      return [...prev, { phone, contactName: nameRaw || undefined }];
    });
  }

  async function submit() {
    setSubmitting(true);
    try {
      const res = await fetch('/api/whatsapp/broadcasts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          templateId,
          templateVars: vars,
          recipients,
          scheduledAt: scheduledAt || undefined,
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        alert(`Create failed: ${j.error}`);
        return;
      }
      const id = j.broadcast?.id;
      if (id && !scheduledAt) {
        // Auto-start? Prefer leaving as DRAFT and offering "Send now" in detail.
      }
      onCreated(id);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-semibold">New Broadcast</h1>
        <button onClick={onCancel} className="text-sm text-gray-500 hover:text-gray-900">
          Cancel
        </button>
      </div>

      <Stepper step={step} />

      <div className="mt-6 space-y-6">
        {step === 1 && (
          <>
            <label className="block">
              <span className="text-sm font-medium">Name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Eid Promo 2026"
                className="mt-1 w-full px-3 py-2 border border-gray-300 rounded text-sm"
              />
            </label>
            <div>
              <span className="text-sm font-medium block mb-2">Template</span>
              <div className="grid gap-2 max-h-80 overflow-y-auto">
                {templates.length === 0 && (
                  <div className="text-sm text-gray-500">
                    No APPROVED templates. Create one in Templates first.
                  </div>
                )}
                {templates.map((t) => (
                  <label
                    key={t.id}
                    className={`flex items-start gap-3 p-3 border rounded cursor-pointer ${
                      templateId === t.id ? 'border-emerald-500 bg-emerald-50' : 'border-gray-200'
                    }`}
                  >
                    <input
                      type="radio"
                      name="template"
                      checked={templateId === t.id}
                      onChange={() => {
                        setTemplateId(t.id);
                        setVars({});
                      }}
                      className="mt-1"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm">{t.name}</div>
                      <div className="text-xs text-gray-500">
                        {t.language} · {t.category} · {t.variable_count} vars
                      </div>
                      <div className="text-xs text-gray-700 mt-1 line-clamp-2">{t.body}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          </>
        )}

        {step === 2 && template && (
          <div className="space-y-4">
            <div className="space-y-2">
              {Array.from({ length: template.variable_count }).map((_, i) => {
                const k = String(i + 1);
                return (
                  <label key={k} className="block">
                    <span className="text-sm font-medium">Variable {`{{${k}}}`}</span>
                    <input
                      value={vars[k] ?? ''}
                      onChange={(e) => setVars((p) => ({ ...p, [k]: e.target.value }))}
                      className="mt-1 w-full px-3 py-2 border border-gray-300 rounded text-sm"
                    />
                  </label>
                );
              })}
              {template.variable_count === 0 && (
                <div className="text-sm text-gray-500">This template has no variables.</div>
              )}
            </div>
            <div className="bg-gray-50 p-3 rounded text-sm whitespace-pre-wrap">{preview}</div>
          </div>
        )}

        {step === 3 && (
          <RecipientsStep
            recipients={recipients}
            setRecipients={setRecipients}
            onCsv={parseCsv}
            onManual={addManual}
          />
        )}

        {step === 4 && (
          <div className="space-y-3">
            <label className="block">
              <span className="text-sm font-medium">Schedule for later (optional)</span>
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-gray-300 rounded text-sm"
              />
              <span className="text-xs text-gray-500 mt-1 block">
                Leave empty to save as DRAFT — you can click "Send now" from detail.
              </span>
            </label>
            <div className="bg-emerald-50 p-3 rounded text-sm">
              {recipients.length} recipients · template{' '}
              <strong>{template?.name ?? '—'}</strong>
            </div>
          </div>
        )}
      </div>

      <div className="flex justify-between mt-6 pt-4 border-t border-gray-100">
        <button
          disabled={step === 1}
          onClick={() => setStep((s) => Math.max(1, s - 1))}
          className="text-sm text-gray-600 disabled:opacity-30"
        >
          ← Back
        </button>
        {step < 4 ? (
          <button
            disabled={
              (step === 1 && (!name.trim() || !templateId)) ||
              (step === 3 && recipients.length === 0)
            }
            onClick={() => setStep((s) => s + 1)}
            className="bg-emerald-600 text-white rounded px-4 py-2 text-sm disabled:opacity-50"
          >
            Next →
          </button>
        ) : (
          <button
            disabled={submitting}
            onClick={submit}
            className="bg-emerald-600 text-white rounded px-4 py-2 text-sm disabled:opacity-50"
          >
            {submitting ? 'Saving…' : scheduledAt ? 'Schedule' : 'Save as Draft'}
          </button>
        )}
      </div>
    </div>
  );
}

function Stepper({ step }: { step: number }) {
  const labels = ['Template', 'Variables', 'Recipients', 'Schedule'];
  return (
    <div className="flex items-center gap-2 text-xs">
      {labels.map((l, i) => {
        const n = i + 1;
        const active = n === step;
        const done = n < step;
        return (
          <div key={l} className="flex items-center gap-2">
            <div
              className={`w-6 h-6 rounded-full flex items-center justify-center ${
                active
                  ? 'bg-emerald-600 text-white'
                  : done
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-gray-200 text-gray-500'
              }`}
            >
              {n}
            </div>
            <span className={active ? 'font-medium' : 'text-gray-500'}>{l}</span>
            {n < labels.length && <span className="text-gray-300 mx-1">→</span>}
          </div>
        );
      })}
    </div>
  );
}

function RecipientsStep({
  recipients,
  setRecipients,
  onCsv,
  onManual,
}: {
  recipients: Recipient[];
  setRecipients: React.Dispatch<React.SetStateAction<Recipient[]>>;
  onCsv: (file: File) => void;
  onManual: (phone: string, name: string) => void;
}) {
  const [phone, setPhone] = useState('');
  const [n, setN] = useState('');

  return (
    <div className="space-y-4">
      <div className="border border-dashed border-gray-300 rounded p-4 text-center">
        <label className="cursor-pointer">
          <span className="text-sm text-emerald-700 underline">Upload CSV</span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onCsv(f);
              e.target.value = '';
            }}
          />
        </label>
        <p className="text-xs text-gray-500 mt-1">Format: phone,name (one per line)</p>
      </div>

      <div className="flex gap-2">
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+971501234567"
          className="flex-1 px-3 py-2 border border-gray-300 rounded text-sm"
        />
        <input
          value={n}
          onChange={(e) => setN(e.target.value)}
          placeholder="Name (optional)"
          className="flex-1 px-3 py-2 border border-gray-300 rounded text-sm"
        />
        <button
          onClick={() => {
            onManual(phone, n);
            setPhone('');
            setN('');
          }}
          className="bg-gray-100 hover:bg-gray-200 rounded px-3 text-sm"
        >
          Add
        </button>
      </div>

      <div className="text-sm text-gray-700">
        {recipients.length} recipient{recipients.length === 1 ? '' : 's'}
      </div>
      {recipients.length > 0 && (
        <div className="border border-gray-200 rounded max-h-60 overflow-y-auto">
          <table className="w-full text-sm">
            <tbody>
              {recipients.map((r) => (
                <tr key={r.phone} className="border-b border-gray-100 last:border-0">
                  <td className="px-3 py-1.5 font-mono text-xs">{r.phone}</td>
                  <td className="px-3 py-1.5">{r.contactName ?? ''}</td>
                  <td className="px-3 py-1.5 text-right">
                    <button
                      onClick={() =>
                        setRecipients((prev) => prev.filter((x) => x.phone !== r.phone))
                      }
                      className="text-xs text-red-600"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
