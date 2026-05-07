'use server';

import bcrypt from 'bcryptjs';
import { signIn } from '@/lib/auth';
import { getAdminClient } from '@/lib/supabase/admin';
import { newId } from '@/lib/utils';
import { AuthError } from 'next-auth';

export interface RegisterResult {
  ok: boolean;
  error?: string;
}

export async function registerAction(_prev: RegisterResult | null, formData: FormData): Promise<RegisterResult> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const name = String(formData.get('name') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const confirm = String(formData.get('confirm') ?? '');

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { ok: false, error: 'Invalid email address' };
  }
  if (name.length < 2) {
    return { ok: false, error: 'Name must be at least 2 characters' };
  }
  if (password.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters' };
  }
  if (password !== confirm) {
    return { ok: false, error: 'Passwords do not match' };
  }

  const supabase = getAdminClient();
  const { data: existing } = await supabase
    .from('app_users')
    .select('id')
    .eq('email', email)
    .maybeSingle();
  if (existing) {
    return { ok: false, error: 'An account with this email already exists' };
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const id = newId('usr');

  const { error: insErr } = await supabase.from('app_users').insert({
    id,
    email,
    name,
    password_hash: passwordHash,
  });
  if (insErr) {
    return { ok: false, error: insErr.message };
  }

  try {
    await signIn('credentials', {
      email,
      password,
      redirectTo: '/whatsapp',
    });
    return { ok: true };
  } catch (err) {
    if (err instanceof AuthError) {
      return { ok: false, error: 'Account created but auto sign-in failed. Try signing in.' };
    }
    throw err;
  }
}
