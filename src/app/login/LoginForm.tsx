'use client';

import Link from 'next/link';
import { use, useActionState } from 'react';
import { useSearchParams } from 'next/navigation';
import { loginAction, type LoginResult } from './actions';

interface Props {
  searchParamsPromise: Promise<{ callbackUrl?: string; error?: string }>;
}

export default function LoginForm({ searchParamsPromise }: Props) {
  const sp = use(searchParamsPromise);
  const liveSp = useSearchParams();
  const callbackUrl = liveSp.get('callbackUrl') ?? sp.callbackUrl ?? '/whatsapp';

  const [state, formAction, pending] = useActionState<LoginResult | null, FormData>(loginAction, null);
  const error = state?.error ?? (sp.error ? 'Invalid credentials' : null);

  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-50 to-teal-50 p-4">
      <form
        action={formAction}
        className="bg-white rounded-xl shadow-lg p-8 w-full max-w-sm space-y-4"
      >
        <div className="text-center">
          <h1 className="text-2xl font-semibold text-emerald-900">Sign in</h1>
          <p className="text-sm text-gray-500 mt-1">WhatsApp Console</p>
        </div>

        <input type="hidden" name="callbackUrl" value={callbackUrl} />

        <label className="block">
          <span className="text-sm font-medium">Email</span>
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            className="mt-1 w-full px-3 py-2 border border-gray-300 rounded text-sm"
          />
        </label>

        <label className="block">
          <span className="text-sm font-medium">Password</span>
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
            className="mt-1 w-full px-3 py-2 border border-gray-300 rounded text-sm"
          />
        </label>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded px-3 py-2">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={pending}
          className="w-full bg-emerald-600 text-white rounded py-2 font-medium hover:bg-emerald-700 disabled:opacity-50"
        >
          {pending ? 'Signing in…' : 'Sign in'}
        </button>

        <div className="text-center text-sm text-gray-500">
          Don&apos;t have an account?{' '}
          <Link href="/register" className="text-emerald-700 hover:underline">
            Create one
          </Link>
        </div>
      </form>
    </main>
  );
}
