import crypto from 'node:crypto';
import { appUrl } from './app-url';
import { inviteTemplate } from './email-templates';
import { sendEmail } from './email';
import { AppError } from './errors';
import { formatPhone } from './validation';
import { createAdminClient } from './supabase/admin';

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

const INVITE_TTL_DAYS = 7;

/**
 * Gera um convite para o profissional confirmar o e-mail e criar a própria
 * senha. Apenas o hash SHA-256 do token é armazenado (igual a hash_token SQL).
 */
export async function createAndSendInvite(opts: {
  establishmentId: string;
  professionalId: string;
  createdBy: string | null;
}): Promise<{ email: string; sent: boolean; dev: boolean; url: string }> {
  const admin = createAdminClient();
  const { data: prof } = await admin
    .from('professionals')
    .select('id, establishment_id, first_name, last_name, email, active')
    .eq('id', opts.professionalId)
    .eq('establishment_id', opts.establishmentId)
    .maybeSingle();
  if (!prof) throw new AppError('NAO_ENCONTRADO');
  if (!prof.active) throw new AppError('PROFISSIONAL_INVALIDO');
  const { data: est } = await admin
    .from('establishments')
    .select('id, name, email')
    .eq('id', opts.establishmentId)
    .single();
  if (!est) throw new AppError('NAO_ENCONTRADO');

  const token = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86400_000).toISOString();
  const { error } = await admin.from('professional_invites').insert({
    establishment_id: opts.establishmentId,
    professional_id: opts.professionalId,
    email: prof.email,
    token_hash: sha256Hex(token),
    expires_at: expiresAt,
    created_by: opts.createdBy,
  });
  if (error) {
    console.error('[convite] falha ao registrar', error.message);
    throw new AppError('DADOS_INVALIDOS');
  }

  const url = appUrl(`/convite/${token}`);
  const mail = await sendEmail({
    to: prof.email,
    template: 'invite',
    replyTo: est.email ?? undefined,
    content: inviteTemplate({
      establishmentName: est.name,
      professionalName: `${prof.first_name} ${prof.last_name}`.trim(),
      email: prof.email,
      url,
    }),
  });
  return { email: prof.email, sent: mail.sent, dev: mail.dev, url };
}

/** Localiza um convite válido pelo token em texto puro. */
export async function findInviteByToken(token: string) {
  if (!/^[a-f0-9]{48}$/i.test(token)) return null;
  const admin = createAdminClient();
  const { data } = await admin
    .from('professional_invites')
    .select(
      'id, establishment_id, professional_id, email, expires_at, accepted_at, professionals(first_name,last_name,active), establishments(name,slug,primary_color,logo_url)',
    )
    .eq('token_hash', sha256Hex(token))
    .maybeSingle();
  return data;
}

export function inviteState(invite: { expires_at: string; accepted_at: string | null }): 'ok' | 'used' | 'expired' {
  if (invite.accepted_at) return 'used';
  if (new Date(invite.expires_at).getTime() < Date.now()) return 'expired';
  return 'ok';
}

export function inviteProfessionalName(invite: { professionals?: unknown }): string {
  const p = invite.professionals as { first_name?: string; last_name?: string } | null | undefined;
  return `${p?.first_name ?? ''} ${p?.last_name ?? ''}`.trim() || 'Profissional';
}

export { formatPhone };
