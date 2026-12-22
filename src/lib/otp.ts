import { generateOtpCode, hashOtp } from './email';
import { AppError } from './errors';
import { createAdminClient } from './supabase/admin';

export type EmailCodePurpose = 'guest_booking' | 'history_lookup' | 'client_signup';

export interface EmailCodeRow {
  id: string;
  purpose: EmailCodePurpose;
  email: string;
  code_hash: string;
  payload: Record<string, unknown>;
  expires_at: string;
  attempts: number;
  consumed_at: string | null;
  created_at: string;
}

const CODE_TTL_MINUTES = 15;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 45;

/** Cria um código OTP de 6 dígitos (hash no banco) com limite de reenvio. */
export async function issueEmailCode(input: {
  purpose: EmailCodePurpose;
  email: string;
  payload?: Record<string, unknown>;
}): Promise<{ id: string; code: string }> {
  const admin = createAdminClient();
  const email = input.email.trim().toLowerCase();
  const since = new Date(Date.now() - RESEND_COOLDOWN_SECONDS * 1000).toISOString();
  const { data: recent } = await admin
    .from('email_codes')
    .select('id')
    .eq('email', email)
    .eq('purpose', input.purpose)
    .gte('created_at', since)
    .limit(1);
  if (recent && recent.length > 0) throw new AppError('MUITAS_SOLICITACOES');

  const code = generateOtpCode();
  const code_hash = await hashOtp(code);
  const expires_at = new Date(Date.now() + CODE_TTL_MINUTES * 60_000).toISOString();
  const { data, error } = await admin
    .from('email_codes')
    .insert({ purpose: input.purpose, email, code_hash, payload: input.payload ?? {}, expires_at })
    .select('id')
    .single();
  if (error || !data) throw new AppError('DADOS_INVALIDOS');
  return { id: data.id as string, code };
}

/** Valida o código sem consumi-lo (conta tentativas). */
export async function verifyEmailCode(input: {
  id: string;
  purpose: EmailCodePurpose;
  email: string;
  code: string;
}): Promise<EmailCodeRow> {
  const admin = createAdminClient();
  const { data } = await admin
    .from('email_codes')
    .select('*')
    .eq('id', input.id)
    .eq('purpose', input.purpose)
    .maybeSingle();
  if (!data) throw new AppError('CODIGO_NAO_ENCONTRADO');
  const row = data as EmailCodeRow;
  if (row.email.toLowerCase() !== input.email.trim().toLowerCase()) throw new AppError('CODIGO_INVALIDO');
  if (row.consumed_at) throw new AppError('CODIGO_INVALIDO');
  if (new Date(row.expires_at).getTime() < Date.now()) throw new AppError('CODIGO_EXPIRADO');
  if (row.attempts >= MAX_ATTEMPTS) throw new AppError('CODIGO_TENTATIVAS');
  const hash = await hashOtp(input.code.trim());
  if (hash !== row.code_hash) {
    await admin.from('email_codes').update({ attempts: row.attempts + 1 }).eq('id', row.id);
    throw new AppError('CODIGO_INVALIDO');
  }
  return row;
}

export async function consumeEmailCode(id: string): Promise<void> {
  const admin = createAdminClient();
  await admin
    .from('email_codes')
    .update({ consumed_at: new Date().toISOString() })
    .eq('id', id)
    .is('consumed_at', null);
}

export async function emailCodeRateRemaining(email: string, purpose: EmailCodePurpose): Promise<number> {
  const admin = createAdminClient();
  const since = new Date(Date.now() - RESEND_COOLDOWN_SECONDS * 1000).toISOString();
  const { data } = await admin
    .from('email_codes')
    .select('created_at')
    .eq('email', email.trim().toLowerCase())
    .eq('purpose', purpose)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(1);
  if (!data || data.length === 0) return 0;
  return Math.max(0, Math.ceil(RESEND_COOLDOWN_SECONDS - (Date.now() - new Date(data[0].created_at).getTime()) / 1000));
}
