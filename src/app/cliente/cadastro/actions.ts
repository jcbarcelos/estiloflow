'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { clientSignupCodeTemplate } from '@/lib/email-templates';
import { isEmailDevMode, sendEmail } from '@/lib/email';
import { AppError, extractErrorCode } from '@/lib/errors';
import { consumeEmailCode, issueEmailCode, verifyEmailCode } from '@/lib/otp';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { findAuthUserByEmail } from '@/lib/users';
import { isStrongEnoughPassword, isValidEmail, isValidPhone, normalizeEmail, normalizePhone } from '@/lib/validation';
import type { ActionState } from '@/lib/types';

/** Etapa 1: valida os dados e envia o código de confirmação para o e-mail. */
export async function sendClientSignupCode(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const name = String(formData.get('name') ?? '').trim();
    const email = normalizeEmail(String(formData.get('email') ?? ''));
    const rawPhone = String(formData.get('phone') ?? '').trim();
    const password = String(formData.get('password') ?? '');
    const confirm = String(formData.get('confirm') ?? '');

    if (name.length < 2 || name.length > 120) throw new AppError('NOME_INVALIDO');
    if (!isValidEmail(email)) throw new AppError('EMAIL_INVALIDO');
    if (rawPhone && !isValidPhone(rawPhone)) throw new AppError('TELEFONE_INVALIDO');
    if (!isStrongEnoughPassword(password)) throw new AppError('SENHA_CURTA');
    if (password !== confirm) throw new AppError('SENHAS_DIFERENTES');

    const admin = createAdminClient();
    const existing = await findAuthUserByEmail(admin, email);
    if (existing) throw new AppError('JA_EXISTE_CONTA');

    const issued = await issueEmailCode({
      purpose: 'client_signup',
      email,
      payload: { name, phone: rawPhone ? normalizePhone(rawPhone) : null },
    });
    const mail = await sendEmail({
      to: email,
      template: 'client_signup_code',
      content: clientSignupCodeTemplate(name, issued.code),
    });
    if (!mail.sent) throw new AppError('EMAIL_ENVIO_FALHOU');

    return { ok: true, code: 'codigo-reenviado', verifyId: issued.id, devCode: mail.dev && isEmailDevMode() ? issued.code : undefined };
  } catch (e) {
    return { ok: false, code: extractErrorCode(e) };
  }
}

/** Etapa 2: confere o código, cria a conta de cliente, vincula o histórico e faz login. */
export async function completeClientSignup(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let createdUserId: string | null = null;
  try {
    const verifyId = String(formData.get('verifyId') ?? '');
    const email = normalizeEmail(String(formData.get('email') ?? ''));
    const name = String(formData.get('name') ?? '').trim();
    const rawPhone = String(formData.get('phone') ?? '').trim();
    const password = String(formData.get('password') ?? '');
    const code = String(formData.get('code') ?? '').replace(/\D/g, '');

    if (!verifyId || code.length !== 6) throw new AppError('CODIGO_INVALIDO');
    if (!isValidEmail(email)) throw new AppError('EMAIL_INVALIDO');
    if (name.length < 2) throw new AppError('NOME_INVALIDO');
    if (!isStrongEnoughPassword(password)) throw new AppError('SENHA_CURTA');

    const row = await verifyEmailCode({ id: verifyId, purpose: 'client_signup', email, code });
    const admin = createAdminClient();

    const existing = await findAuthUserByEmail(admin, email);
    if (existing) throw new AppError('JA_EXISTE_CONTA');

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: name, phone: rawPhone ? normalizePhone(rawPhone) : '' },
    });
    if (createError || !created?.user) {
      if (/already|registered|exists/i.test(createError?.message ?? '')) throw new AppError('JA_EXISTE_CONTA');
      throw new AppError('DADOS_INVALIDOS');
    }
    createdUserId = created.user.id;

    // Vincula automaticamente o histórico de agendamentos feito sem conta com este e-mail.
    await admin.from('clients').update({ profile_id: created.user.id }).is('profile_id', null).eq('email', email);
    await consumeEmailCode(row.id);

    const supabase = await createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) {
      createdUserId = null;
      redirect('/cliente/entrar?ok=cliente-cadastrado');
    }
    revalidatePath('/cliente');
    revalidatePath('/meus-agendamentos');
    redirect('/cliente?ok=cliente-cadastrado');
  } catch (e) {
    if (e && typeof e === 'object' && 'digest' in e && String((e as { digest?: string }).digest).startsWith('NEXT_REDIRECT')) throw e;
    if (createdUserId) {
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
