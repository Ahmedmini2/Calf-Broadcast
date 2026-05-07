'use server';

import { signIn } from '@/lib/auth';
import { AuthError } from 'next-auth';

export interface LoginResult {
  ok: boolean;
  error?: string;
}

export async function loginAction(_prev: LoginResult | null, formData: FormData): Promise<LoginResult> {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const callbackUrl = String(formData.get('callbackUrl') ?? '/whatsapp');

  try {
    await signIn('credentials', {
      email,
      password,
      redirectTo: callbackUrl,
    });
    return { ok: true };
  } catch (err) {
    if (err instanceof AuthError) {
      return { ok: false, error: 'Invalid email or password' };
    }
    // signIn throws a NEXT_REDIRECT internal error on success — re-throw to let Next handle it.
    throw err;
  }
}
