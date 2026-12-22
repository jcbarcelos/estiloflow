'use server';

import { redirect } from 'next/navigation';
import { getMyContext, homePathForContext, safeNextPath } from '@/lib/auth';
import { AppError, extractErrorCode } from '@/lib/errors';
import { createClient } from '@/lib/supabase/server';
import { isValidEmail, normalizeEmail } from '@/lib/validation';
import type { ActionState } from '@/lib/types';

export async function loginUser(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const email = normalizeEmail(String(formData.get('email') ?? ''));
    const password = String(formData.get('password') ?? '');
    const next = String(formData.get('next') ?? '');
    if (!isValidEmail(email) || !password) throw new AppError('SENHA_INVALIDA');

    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new AppError('SENHA_INVALIDA');

    const ctx = await getMyContext();
    const destination = next ? safeNextPath(next, homePathForContext(ctx)) : homePathForContext(ctx);
    redirect(destination);
  } catch (e) {
    if (e && typeof e === 'object' && 'digest' in e && String((e as { digest?: string }).digest).startsWith('NEXT_REDIRECT')) throw e;
    return { ok: false, code: extractErrorCode(e) };
  }
  return null;
}
