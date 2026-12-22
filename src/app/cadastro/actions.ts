'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { signupCodeTemplate } from '@/lib/email-templates';
import { isEmailDevMode, sendEmail, generateOtpCode, hashOtp, timingSafeEqual } from '@/lib/email';
import { extractErrorCode, AppError } from '@/lib/errors';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { findAuthUserByEmail } from '@/lib/users';
import type { ActionState } from '@/lib/types';
import {
  cleanDocument,
  isStrongEnoughPassword,
  isValidEmail,
  isValidPhone,
  normalizeEmail,
  normalizePhone,
  validateDocument,
} from '@/lib/validation';

const COOKIE = 'ef_signup';
const CODE_TTL_MS = 15 * 60 * 1000;

interface SignupPayload {
  name: string;
  document: string;
  document_type: 'cpf' | 'cnpj';
  email: string;
  phone: string;
  instagram: string | null;
  plan_slug: string;
}

function normalizeInstagram(value: string): string | null {
  const v = value.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@+/, '').replace(/\/+$/, '');
  return v ? `@${v.slice(0, 60)}` : null;
}

async function setSignupCookie(token: string) {
  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/cadastro',
    maxAge: 30 * 60,
  });
}

export async function clearSignupCookie() {
  const store = await cookies();
  store.delete({ name: COOKIE, path: '/cadastro' });
}

/** Etapa 1: valida os dados, cria a verificação e envia o código por e-mail. */
export async function startSignup(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const name = String(formData.get('name') ?? '').trim();
    const rawDocument = String(formData.get('document') ?? '');
    const rawPhone = String(formData.get('phone') ?? '');
    const email = normalizeEmail(String(formData.get('email') ?? ''));
    const instagram = normalizeInstagram(String(formData.get('instagram') ?? ''));
    const planSlug = String(formData.get('plan') ?? '').trim();

    if (name.length < 2 || name.length > 120) throw new AppError('NOME_ESTABELECIMENTO');
    const doc = validateDocument(rawDocument);
    if (!doc.valid || !doc.type) throw new AppError('DOCUMENTO_INVALIDO');
    if (!isValidPhone(rawPhone)) throw new AppError('TELEFONE_INVALIDO');
    if (!isValidEmail(email)) throw new AppError('EMAIL_INVALIDO');

    const admin = createAdminClient();
    const { data: plan } = await admin.from('plans').select('id,slug,name,is_active').eq('slug', planSlug).eq('is_active', true).maybeSingle();
    if (!plan) throw new AppError('PLANO_INVALIDO');

    const { data: existingDoc } = await admin.from('establishments').select('id').eq('document', doc.digits).maybeSingle();
    if (existingDoc) throw new AppError('DOCUMENTO_JA_CADASTRADO');

    const existingUser = await findAuthUserByEmail(admin, email);
    if (existingUser) throw new AppError('EMAIL_JA_CADASTRADO');

    // Limite de reenvio: uma nova solicitação por minuto para o mesmo e-mail.
    const since = new Date(Date.now() - 60_000).toISOString();
    const { data: recent } = await admin
      .from('signup_verifications')
      .select('id')
      .eq('email', email)
      .gte('created_at', since)
      .is('consumed_at', null)
      .limit(1);
    if (recent && recent.length > 0) throw new AppError('MUITAS_SOLICITACOES');

    const code = generateOtpCode();
    const codeHash = await hashOtp(code);
    const payload: SignupPayload = {
      name,
      document: doc.digits,
      document_type: doc.type,
      email,
      phone: normalizePhone(rawPhone),
      instagram,
      plan_slug: plan.slug,
    };

    const { data: verification, error } = await admin
      .from('signup_verifications')
      .insert({
        email,
        code_hash: codeHash,
        payload,
        expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString(),
      })
      .select('token')
      .single();
    if (error || !verification) throw new AppError('DADOS_INVALIDOS');

    const mail = await sendEmail({
      to: email,
      template: 'signup_code',
      content: signupCodeTemplate(name, code),
    });
    if (!mail.sent) throw new AppError('EMAIL_ENVIO_FALHOU');

    await setSignupCookie(verification.token as string);
    const dev = isEmailDevMode();
    redirect(`/cadastro/verificar${dev ? `?dev=${code}` : ''}`);
  } catch (e) {
    if (e && typeof e === 'object' && 'digest' in e && String((e as { digest?: string }).digest).startsWith('NEXT_REDIRECT')) throw e;
    return { ok: false, code: extractErrorCode(e) };
  }
  return null;
}

export interface SignupVerificationRow {
  id: string;
  token: string;
  email: string;
  code_hash: string;
  payload: SignupPayload;
  expires_at: string;
  attempts: number;
  verified_at: string | null;
  consumed_at: string | null;
}

export async function getPendingSignup(): Promise<SignupVerificationRow | null> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from('signup_verifications')
      .select('*')
      .eq('token', token)
      .is('consumed_at', null)
      .maybeSingle();
    if (!data) return null;
    if (new Date(data.expires_at).getTime() < Date.now()) return null;
    return data as SignupVerificationRow;
  } catch {
    return null;
  }
}

/** Etapa 2: confere o código, cria a conta e o estabelecimento, e faz login. */
export async function verifySignupAndCreate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let createdUserId: string | null = null;
  let verificationId: string | null = null;
  try {
    const code = String(formData.get('code') ?? '').replace(/\D/g, '');
    const password = String(formData.get('password') ?? '');
    const confirm = String(formData.get('confirm') ?? '');

    if (code.length !== 6) throw new AppError('CODIGO_INVALIDO');
    if (!isStrongEnoughPassword(password)) throw new AppError('SENHA_CURTA');
    if (password !== confirm) throw new AppError('SENHAS_DIFERENTES');

    const verification = await getPendingSignup();
    if (!verification) throw new AppError('VERIFICACAO_EXPIRADA');
    verificationId = verification.id;

    const admin = createAdminClient();
    const payload = verification.payload;

    if (verification.verified_at) {
      // Código já validado nesta sessão: apenas garante que não expirou.
      if (new Date(verification.expires_at).getTime() < Date.now()) throw new AppError('VERIFICACAO_EXPIRADA');
    } else {
      if (verification.attempts >= 5) throw new AppError('CODIGO_TENTATIVAS');
      const hash = await hashOtp(code);
      if (!timingSafeEqual(hash, verification.code_hash)) {
        await admin.from('signup_verifications').update({ attempts: verification.attempts + 1 }).eq('id', verification.id);
        throw new AppError('CODIGO_INVALIDO');
      }
      await admin.from('signup_verifications').update({ verified_at: new Date().toISOString() }).eq('id', verification.id);
    }

    // Revalidações de corrida (documento/plano podem ter mudado desde o envio).
    const { data: existingDoc } = await admin.from('establishments').select('id').eq('document', payload.document).maybeSingle();
    if (existingDoc) throw new AppError('DOCUMENTO_JA_CADASTRADO');
    const existingUser = await findAuthUserByEmail(admin, payload.email);
    if (existingUser) throw new AppError('EMAIL_JA_CADASTRADO');

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: payload.email,
      password,
      email_confirm: true,
      user_metadata: { full_name: payload.name, phone: payload.phone },
    });
    if (createError || !created?.user) {
      const msg = createError?.message ?? '';
      if (/already|registered|exists/i.test(msg)) throw new AppError('EMAIL_JA_CADASTRADO');
      throw new AppError('DADOS_INVALIDOS');
    }
    createdUserId = created.user.id;

    const { error: rpcError } = await admin.rpc('create_establishment_for_owner', {
      p_user_id: created.user.id,
      p_name: payload.name,
      p_document: payload.document,
      p_document_type: payload.document_type,
      p_email: payload.email,
      p_phone: payload.phone,
      p_instagram: payload.instagram,
      p_plan_slug: payload.plan_slug,
      p_slug: null,
    });
    if (rpcError) {
      await admin.auth.admin.deleteUser(created.user.id);
      createdUserId = null;
      throw new AppError(extractErrorCode(rpcError));
    }

    await admin
      .from('signup_verifications')
      .update({ consumed_at: new Date().toISOString(), attempts: verification.attempts })
      .eq('id', verification.id);
    await clearSignupCookie();

    const supabase = await createServerSupabase();
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: payload.email, password });
    if (signInError) {
      return { ok: true, redirectTo: '/entrar?ok=conta-criada' };
    }
    redirect('/onboarding?bemvindo=1');
  } catch (e) {
    if (e && typeof e === 'object' && 'digest' in e && String((e as { digest?: string }).digest).startsWith('NEXT_REDIRECT')) throw e;
    if (createdUserId && verificationId) {
      // Falha após criar o usuário: remove para permitir nova tentativa limpa.
      try {
        const admin = createAdminClient();
        await admin.auth.admin.deleteUser(createdUserId);
      } catch {
        /* ignore */
      }
    }
    return { ok: false, code: extractErrorCode(e) };
  }
  return null;
}

/** Reenvia o código para a verificação pendente. */
export async function resendSignupCode(_prev: ActionState = null, _formData?: FormData): Promise<ActionState> {
  try {
    const verification = await getPendingSignup();
    if (!verification) throw new AppError('VERIFICACAO_EXPIRADA');
    const admin = createAdminClient();
    const since = new Date(Date.now() - 60_000).toISOString();
    const { data: recent } = await admin
      .from('signup_verifications')
      .select('id')
      .eq('id', verification.id)
      .gte('created_at', since)
      .maybeSingle();
    if (recent) throw new AppError('MUITAS_SOLICITACOES');

    const code = generateOtpCode();
    const codeHash = await hashOtp(code);
    const { error } = await admin
      .from('signup_verifications')
      .update({
        code_hash: codeHash,
        expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString(),
        attempts: 0,
        verified_at: null,
        created_at: new Date().toISOString(),
      })
      .eq('id', verification.id);
    if (error) throw new AppError('DADOS_INVALIDOS');

    const mail = await sendEmail({
      to: verification.email,
      template: 'signup_code',
      content: signupCodeTemplate(verification.payload.name, code),
    });
    if (!mail.sent) throw new AppError('EMAIL_ENVIO_FALHOU');
    return { ok: true, code: 'codigo-reenviado', devCode: isEmailDevMode() ? code : undefined };
  } catch (e) {
    return { ok: false, code: extractErrorCode(e) };
  }
}

/** Troca o e-mail: descarta a verificação atual e volta ao formulário. */
export async function restartSignup(): Promise<void> {
  await clearSignupCookie();
  redirect('/cadastro');
}

export { cleanDocument };
