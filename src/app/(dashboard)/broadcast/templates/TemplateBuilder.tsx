'use client';

import { useState } from 'react';
import type { TemplateButton } from '@/types/db';

interface Props {
  onClose: () => void;
  onCreated: () => void;
}

type HeaderType = 'NONE' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT';

export default function TemplateBuilder({ onClose, onCreated }: Props) {
  const [name, setName] = useState('');
  const [language, setLanguage] = useState('en');
  const [category, setCategory] = useState('MARKETING');
  const [body, setBody] = useState('');
  const [footer, setFooter] = useState('');
  const [headerType, setHeaderType] = useState<HeaderType>('NONE');
  const [headerText, setHeaderText] = useState('');
  const [headerMediaUrl, setHeaderMediaUrl] = useState('');
  const [headerMediaHandle, setHeaderMediaHandle] = useState('');
  const [uploading, setUploading] = useState(false);
  const [buttons, setButtons] = useState<TemplateButton[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const counts = countButtons(buttons);

  function addButton(type: TemplateButton['type']) {
    if (type === 'QUICK_REPLY' && counts.quick >= 3) return alert('Max 3 quick reply buttons');
    if (type === 'URL' && counts.url >= 2) return alert('Max 2 URL buttons');
    if (type === 'PHONE_NUMBER' && counts.phone >= 1) return alert('Max 1 phone button');
    setButtons((p) => [...p, { type, text: '' }]);
  }

  async function uploadHeader(file: File) {
    if (!['IMAGE', 'VIDEO', 'DOCUMENT'].includes(headerType)) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('headerType', headerType);
      const res = await fetch('/api/whatsapp/templates/upload-header', { method: 'POST', body: fd });
      const j = await res.json();
      if (!res.ok) {
        alert(`Upload failed: ${j.error}`);
        return;
      }
      setHeaderMediaUrl(j.headerMediaUrl);
      setHeaderMediaHandle(j.headerMediaHandle);
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        language,
        category,
        body: body.trim(),
        footer: footer.trim() || undefined,
        buttons: buttons.length ? buttons : undefined,
      };
      if (headerType === 'TEXT' && headerText.trim()) {
        payload.headerType = 'TEXT';
        payload.headerText = headerText.trim();
      } else if (['IMAGE', 'VIDEO', 'DOCUMENT'].includes(headerType)) {
        if (!headerMediaHandle) {
          alert('Upload header media first');
          return;
        }
        payload.headerType = headerType;
        payload.headerMediaHandle = headerMediaHandle;
        payload.headerMediaUrl = headerMediaUrl;
      }

      const res = await fetch('/api/whatsapp/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const j = await res.json();
      if (!res.ok) {
        alert(`Create failed: ${j.error}`);
        return;
      }
      onCreated();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl p-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold">Create Template</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-900">
            ✕
          </button>
        </div>

        <div className="grid gap-3">
          <label className="block">
            <span className="text-sm font-medium">Name (lowercase_with_underscores)</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
              className="mt-1 w-full px-3 py-2 border border-gray-300 rounded text-sm font-mono"
              placeholder="promotion_launch"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-sm font-medium">Language</span>
              <input
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-gray-300 rounded text-sm"
                placeholder="en"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-gray-300 rounded text-sm"
              >
                <option value="MARKETING">MARKETING</option>
                <option value="UTILITY">UTILITY</option>
                <option value="AUTHENTICATION">AUTHENTICATION</option>
              </select>
            </label>
          </div>

          <div>
            <span className="text-sm font-medium">Header (optional)</span>
            <div className="flex gap-2 mt-1 text-xs">
              {(['NONE', 'TEXT', 'IMAGE', 'VIDEO', 'DOCUMENT'] as HeaderType[]).map((h) => (
                <button
                  key={h}
                  onClick={() => setHeaderType(h)}
                  className={`px-3 py-1 rounded-full ${
                    headerType === h ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  {h}
                </button>
              ))}
            </div>
            {headerType === 'TEXT' && (
              <input
                value={headerText}
                onChange={(e) => setHeaderText(e.target.value)}
                placeholder="Header text"
                className="mt-2 w-full px-3 py-2 border border-gray-300 rounded text-sm"
              />
            )}
            {['IMAGE', 'VIDEO', 'DOCUMENT'].includes(headerType) && (
              <div className="mt-2 space-y-2">
                <input
                  type="file"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadHeader(f);
                    e.target.value = '';
                  }}
                  className="text-sm"
                />
                {uploading && <div className="text-xs text-gray-500">Uploading…</div>}
                {headerMediaHandle && (
                  <div className="text-xs text-emerald-700">
                    ✓ Uploaded ({headerMediaHandle.slice(0, 30)}…)
                  </div>
                )}
              </div>
            )}
          </div>

          <label className="block">
            <span className="text-sm font-medium">
              Body{' '}
              <span className="text-xs text-gray-500">
                (Use {`{{1}}`}, {`{{2}}`}, … for variables)
              </span>
            </span>
            <textarea
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="mt-1 w-full px-3 py-2 border border-gray-300 rounded text-sm font-mono"
              placeholder={'Hello {{1}}, your code is {{2}}'}
            />
          </label>

          <label className="block">
            <span className="text-sm font-medium">Footer (optional)</span>
            <input
              value={footer}
              onChange={(e) => setFooter(e.target.value)}
              className="mt-1 w-full px-3 py-2 border border-gray-300 rounded text-sm"
              placeholder="Reply STOP to opt out"
            />
          </label>

          <div>
            <span className="text-sm font-medium">Buttons</span>
            <div className="flex gap-2 mt-1 text-xs">
              <button
                onClick={() => addButton('QUICK_REPLY')}
                className="px-2 py-1 rounded bg-gray-100 hover:bg-gray-200"
              >
                + Quick Reply
              </button>
              <button
                onClick={() => addButton('URL')}
                className="px-2 py-1 rounded bg-gray-100 hover:bg-gray-200"
              >
                + URL
              </button>
              <button
                onClick={() => addButton('PHONE_NUMBER')}
                className="px-2 py-1 rounded bg-gray-100 hover:bg-gray-200"
              >
                + Phone
              </button>
            </div>
            <div className="space-y-2 mt-2">
              {buttons.map((b, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <span className="text-xs text-gray-500 w-20 shrink-0">{b.type}</span>
                  <input
                    value={b.text}
                    onChange={(e) =>
                      setButtons((p) =>
                        p.map((x, j) => (j === i ? { ...x, text: e.target.value.slice(0, 25) } : x))
                      )
                    }
                    placeholder="Button text (≤25)"
                    className="flex-1 px-2 py-1 border border-gray-300 rounded text-sm"
                  />
                  {b.type === 'URL' && (
                    <input
                      value={b.url ?? ''}
                      onChange={(e) =>
                        setButtons((p) => p.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))
                      }
                      placeholder="https://example.com/{{1}}"
                      className="flex-1 px-2 py-1 border border-gray-300 rounded text-sm"
                    />
                  )}
                  {b.type === 'PHONE_NUMBER' && (
                    <input
                      value={b.phone ?? ''}
                      onChange={(e) =>
                        setButtons((p) =>
                          p.map((x, j) => (j === i ? { ...x, phone: e.target.value } : x))
                        )
                      }
                      placeholder="+97150…"
                      className="flex-1 px-2 py-1 border border-gray-300 rounded text-sm"
                    />
                  )}
                  <button
                    onClick={() => setButtons((p) => p.filter((_, j) => j !== i))}
                    className="text-xs text-red-600"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>

          <button
            disabled={submitting || !name.trim() || !body.trim()}
            onClick={submit}
            className="bg-emerald-600 text-white rounded py-2 mt-2 disabled:opacity-50"
          >
            {submitting ? 'Submitting…' : 'Submit to Meta'}
          </button>
        </div>
      </div>
    </div>
  );
}

function countButtons(buttons: TemplateButton[]) {
  const counts = { quick: 0, url: 0, phone: 0 };
  for (const b of buttons) {
    if (b.type === 'QUICK_REPLY') counts.quick++;
    else if (b.type === 'URL') counts.url++;
    else if (b.type === 'PHONE_NUMBER') counts.phone++;
  }
  return counts;
}
