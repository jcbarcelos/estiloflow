'use server';

import { redirect } from 'next/navigation';
import { AppError, extractErrorCode } from '@/lib/errors';
import { findInviteByToken, inviteProfessionalName, inviteState } from '@/lib/invites';
import { createAdminClient } from '@/lib/supabase/admin';
import { createAnonClient } from '@/lib/supabase/server';
import { createClient } from '@/lib/supabase/server';
import { findAuthUserByEmail } from '@/lib/users';
import { isStrongEnoughPassword } from '@/lib/validation';
import type { ActionState } from '@/lib/types';

export async function acceptInvite(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let createdUserId: string | null = null;
  try {
    const token = String(formData.get('token') ?? '');
    const password = String(formData.get('password') ?? '');
    const confirm = String(formData.get('confirm') ?? '');
    if (!isStrongEnoughPassword(password)) throw new AppError('SENHA_CURTA');
    if (password !== confirm) throw new AppError('SENHAS_DIFERENTES');

    const invite = await findInviteByToken(token);
    if (!invite) throw new AppError('CONVITE_INVALIDO');
    const state = inviteState(invite);
    if (state === 'used') throw new AppError('CONVITE_USADO');
    if (state === 'expired') throw new AppError('CONVITE_EXPIRADO');

    const prof = invite.professionals as unknown as { first_name: string; last_name: string; active: boolean } | null;
    if (!prof?.active) throw new AppError('PROFISSIONAL_INVALIDO');
    const email = String(invite.email).toLowerCase();

    const admin = createAdminClient();
    const { data: professional } = await admin
      .from('professionals')
      .select('id, establishment_id, user_id, first_name, last_name, email, active')
      .eq('id', invite.professional_id)
      .eq('establishment_id', invite.establishment_id)
      .maybeSingle();
    if (!professional || !professional.active) throw new AppError('PROFISSIONAL_INVALIDO');
    if (String(professional.email).toLowerCase() !== email) throw new AppError('CONVITE_INVALIDO');

    const existing = await findAuthUserByEmail(admin, email);
    let userId: string;

    if (existing) {
      // Já existe conta com este e-mail: a senha atual confirma a identidade.
      const anon = createAnonClient();
      const { data: signIn, error: signInError } = await anon.auth.signInWithPassword({ email, password });
      if (signInError || !signIn.user) throw new AppError('SENHA_INVALIDA');
      userId = signIn.user.id;
      if (professional.user_id && professional.user_id !== userId) throw new AppError('CONVITE_INVALIDO');

      const { data: membership } = await admin
        .from('establishment_members')
        .select('id, role, professional_id')
        .eq('establishment_id', invite.establishment_id)
        .eq('user_id', userId)
        .maybeSingle();
      if (membership) {
        if (membership.role === 'professional' && membership.professional_id && membership.professional_id !== professional.id) {
          throw new AppError('CONVITE_INVALIDO');
        }
        if (membership.role === 'professional') {
          await admin.from('establishment_members').update({ professional_id: professional.id }).eq('id', membership.id);
        }
      } else {
        const { error: memberError } = await admin.from('establishment_members').insert({
          establishment_id: invite.establishment_id,
          user_id: userId,
          role: 'professional',
          professional_id: professional.id,
        });
        if (memberError) throw new AppError('DADOS_INVALIDOS');
      }
    } else {
      if (professional.user_id) throw new AppError('CONVITE_INVALIDO');
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: inviteProfessionalName(invite) },
      });
      if (createError || !created?.user) {
        const msg = createError?.message ?? '';
        if (/already|registered|exists/i.test(msg)) throw new AppError('JA_EXISTE_CONTA');
        throw new AppError('DADOS_INVALIDOS');
      }
      createdUserId = created.user.id;
      userId = created.user.id;

      const { error: memberError } = await admin.from('establishment_members').insert({
        establishment_id: invite.establishment_id,
        user_id: userId,
        role: 'professional',
        professional_id: professional.id,
      });
      if (memberError) throw new AppError('DADOS_INVALIDOS');
    }

    const { error: linkError } = await admin
      .from('professionals')
      .update({ user_id: userId })
      .eq('id', professional.id)
      .eq('establishment_id', invite.establishment_id);
    if (linkError) throw new AppError('DADOS_INVALIDOS');

    await admin
      .from('professional_invites')
      .update({ accepted_at: new Date().toISOString() })
      .eq('id', invite.id)
      .is('accepted_at', null);
    // Outros convites pendentes deste profissional perdem a validade.
    await admin
      .from('professional_invites')
      .update({ expires_at: new Date().toISOString() })
      .eq('professional_id', professional.id)
      .is('accepted_at', null)
      .neq('id', invite.id);

    const supabase = await createClient();
    const { error: loginError } = await supabase.auth.signInWithPassword({ email, password });
    if (loginError) return { ok: true, redirectTo: '/entrar?ok=convite-aceito' };
    redirect('/profissional?ok=convite-aceito');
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
