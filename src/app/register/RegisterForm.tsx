'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { registerAction, type RegisterResult } from './actions';

export default function RegisterForm() {
  const [state, formAction, pending] = useActionState<RegisterResult | null, FormData>(
    registerAction,
    null,
  );
  const error = state?.error;

  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-50 to-teal-50 p-4">
      <form
        action={formAction}
        className="bg-white rounded-xl shadow-lg p-8 w-full max-w-sm space-y-4"
      >
        <div className="text-center">
          <h1 className="text-2xl font-semibold text-emerald-900">Create account</h1>
          <p className="text-sm text-gray-500 mt-1">WhatsApp Console</p>
        </div>

        <label className="block">
          <span className="text-sm font-medium">Name</span>
          <input
            type="text"
            name="name"
            autoComplete="name"
            required
            className="mt-1 w-full px-3 py-2 border border-gray-300 rounded text-sm"
          />
        </label>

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
            autoComplete="new-password"
            required
            minLength={8}
            className="mt-1 w-full px-3 py-2 border border-gray-300 rounded text-sm"
          />
          <span className="text-xs text-gray-500">At least 8 characters</span>
        </label>

        <label className="block">
          <span className="text-sm font-medium">Confirm password</span>
          <input
            type="password"
            name="confirm"
            autoComplete="new-password"
            required
            minLength={8}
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
          {pending ? 'Creating account…' : 'Create account'}
        </button>

        <div className="text-center text-sm text-gray-500">
          Already have an account?{' '}
          <Link href="/login" className="text-emerald-700 hover:underline">
            Sign in
          </Link>
        </div>
      </form>
    </main>
  );
}
