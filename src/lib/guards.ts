import { redirect } from 'next/navigation';
import { getMyContext } from './auth';
import { AppError } from './errors';
import type { FeatureKey, MembershipContext, MyContext } from './types';

export interface OwnerContext {
  userId: string;
  email: string | null;
  estId: string;
  membership: MembershipContext;
}

export interface ProfessionalContext extends OwnerContext {
  professionalId: string;
}

function notLoggedRedirect(next: string): never {
  redirect(`/entrar?next=${encodeURIComponent(next)}`);
}

/** Para páginas do painel do proprietário. */
export async function requireOwnerPage(opts: { allowBlocked?: boolean; feature?: FeatureKey; next?: string } = {}): Promise<OwnerContext> {
  const ctx = await getMyContext();
  if (!ctx) notLoggedRedirect(opts.next ?? '/painel');
  const membership = ctx.memberships.find((m) => m.role === 'owner');
  if (!membership) {
    if (ctx.memberships.some((m) => m.role === 'professional')) redirect('/profissional');
    if (ctx.platform_admin) redirect('/admin');
    redirect('/cliente');
  }
  if (!membership.access.allowed && !opts.allowBlocked) {
    redirect('/painel/assinatura?bloqueado=1');
  }
  if (opts.feature && !membership.access.features[opts.feature]) {
    redirect(`/painel/assinatura?recurso=${opts.feature}`);
  }
  return { userId: ctx.user_id!, email: ctx.email, estId: membership.establishment_id, membership };
}

/** Para Server Actions do proprietário: lança AppError em vez de redirecionar. */
export async function requireOwnerAction(opts: { allowBlocked?: boolean; feature?: FeatureKey } = {}): Promise<OwnerContext> {
  const ctx = await getMyContext();
  if (!ctx) throw new AppError('SEM_ACESSO');
  const membership = ctx.memberships.find((m) => m.role === 'owner');
  if (!membership) throw new AppError('SEM_PERMISSAO');
  if (!membership.access.allowed && !opts.allowBlocked) throw new AppError('ACESSO_BLOQUEADO');
  if (opts.feature && !membership.access.features[opts.feature]) throw new AppError('RECURSO_PREMIUM');
  return { userId: ctx.user_id!, email: ctx.email, estId: membership.establishment_id, membership };
}

/** Para páginas do modo profissional. */
export async function requireProfessionalPage(opts: { next?: string } = {}): Promise<ProfessionalContext> {
  const ctx = await getMyContext();
  if (!ctx) notLoggedRedirect(opts.next ?? '/profissional');
  const membership = ctx.memberships.find((m) => m.role === 'professional' && m.professional_id);
  if (!membership || !membership.professional_id) {
    if (ctx.memberships.some((m) => m.role === 'owner')) redirect('/painel');
    if (ctx.platform_admin) redirect('/admin');
    redirect('/cliente');
  }
  return {
    userId: ctx.user_id!,
    email: ctx.email,
    estId: membership.establishment_id,
    professionalId: membership.professional_id,
    membership,
  };
}

export async function requireProfessionalAction(): Promise<ProfessionalContext> {
  const ctx = await getMyContext();
  if (!ctx) throw new AppError('SEM_ACESSO');
  const membership = ctx.memberships.find((m) => m.role === 'professional' && m.professional_id);
  if (!membership || !membership.professional_id) throw new AppError('SEM_PERMISSAO');
  return {
    userId: ctx.user_id!,
    email: ctx.email,
    estId: membership.establishment_id,
    professionalId: membership.professional_id,
    membership,
  };
}

export async function requirePlatformAdminPage(next = '/admin'): Promise<MyContext> {
  const ctx = await getMyContext();
  if (!ctx) notLoggedRedirect(next);
  if (!ctx.platform_admin) redirect(ctx.memberships.some((m) => m.role === 'owner') ? '/painel' : '/entrar');
  return ctx;
}

export async function requirePlatformAdminAction(): Promise<MyContext> {
  const ctx = await getMyContext();
  if (!ctx || !ctx.platform_admin) throw new AppError('SEM_PERMISSAO');
  return ctx;
}

/** Exige apenas um usuário autenticado (qualquer papel). */
export async function requireUserPage(next: string): Promise<MyContext> {
  const ctx = await getMyContext();
  if (!ctx) notLoggedRedirect(next);
  return ctx;
}

export async function getOptionalContext(): Promise<MyContext | null> {
  return getMyContext();
}
