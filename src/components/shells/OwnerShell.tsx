'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  CalendarDays,
  Clock,
  CreditCard,
  Crown,
  ExternalLink,
  LayoutDashboard,
  ListOrdered,
  Lock,
  Package,
  Scissors,
  Settings,
  Sparkles,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { BrandMark, cn } from '@/components/ui';
import { LogoutButton } from '@/components/LogoutButton';
import type { AccessState, FeatureKey } from '@/lib/types';
import { formatDateKey } from '@/lib/datetime';
import { daysUntil, dateKeyInTz } from '@/lib/datetime';
import type { CSSProperties, ReactNode } from 'react';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  feature?: FeatureKey;
  exact?: boolean;
}

const SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Operação',
    items: [
      { href: '/painel', label: 'Visão geral', icon: LayoutDashboard, exact: true },
      { href: '/painel/agenda', label: 'Agenda', icon: CalendarDays },
      { href: '/painel/fila', label: 'Fila de espera', icon: ListOrdered },
      { href: '/painel/clientes', label: 'Clientes', icon: Users },
      { href: '/painel/crm', label: 'CRM e campanhas', icon: Sparkles, feature: 'crm' },
    ],
  },
  {
    title: 'Seu negócio',
    items: [
      { href: '/painel/servicos', label: 'Serviços', icon: Scissors },
      { href: '/painel/equipe', label: 'Equipe', icon: UserCog },
      { href: '/painel/horarios', label: 'Horários', icon: Clock },
    ],
  },
  {
    title: 'Premium',
    items: [
      { href: '/painel/estoque', label: 'Estoque', icon: Package, feature: 'inventory' },
      { href: '/painel/clube', label: 'Clube de assinaturas', icon: Crown, feature: 'club' },
      { href: '/painel/financeiro', label: 'Financeiro', icon: Wallet, feature: 'finance' },
    ],
  },
  {
    title: 'Conta',
    items: [
      { href: '/painel/assinatura', label: 'Assinatura', icon: CreditCard },
      { href: '/painel/configuracoes', label: 'Configurações', icon: Settings },
    ],
  },
];

export interface OwnerShellProps {
  est: {
    id: string;
    name: string;
    slug: string;
    logo_url: string | null;
    is_published: boolean;
    onboarding_completed_at: string | null;
    timezone: string;
  };
  access: AccessState;
  userEmail: string | null;
  themeStyle: CSSProperties;
  children: ReactNode;
}

function isActive(pathname: string, item: NavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function OwnerShell({ est, access, userEmail, themeStyle, children }: OwnerShellProps) {
  const pathname = usePathname();
  const blocked = !access.allowed;
  const trialDaysLeft = access.phase === 'trialing' && access.trial_ends_at ? daysUntil(access.trial_ends_at) : null;

  // Enquanto bloqueado, somente a página de assinatura fica acessível.
  const effectivePath = blocked ? '/painel/assinatura' : pathname;

  function renderLink(item: NavItem, mobile = false) {
    const lockedFeature = item.feature && !access.features[item.feature];
    const active = isActive(effectivePath, item);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? 'page' : undefined}
        data-testid={mobile ? undefined : `nav-${item.href.split('/').pop() || 'home'}`}
        className={cn(
          mobile
            ? 'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition'
            : 'flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-semibold transition',
          mobile
            ? active
              ? 'tenant-primary-bg'
              : 'bg-white text-ink/65 hover:text-ink'
            : active
              ? 'tenant-primary-bg shadow-soft'
              : 'text-ink/65 hover:bg-white hover:text-ink',
        )}
        style={!mobile && active ? { backgroundColor: 'var(--t-primary)', color: 'var(--t-on-primary)' } : undefined}
      >
        <item.icon size={mobile ? 14 : 17} aria-hidden="true" />
        {item.label}
        {lockedFeature && (
          <span
            className={cn(
              'ml-auto inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide',
              mobile ? 'bg-gold/25 text-[#7a5a14]' : active ? 'bg-white/20' : 'bg-gold/20 text-[#7a5a14]',
            )}
          >
            <Lock size={9} aria-hidden="true" /> Premium
          </span>
        )}
      </Link>
    );
  }

  return (
    <div className="tenant-scope min-h-screen" style={themeStyle} data-testid="owner-shell">
      {/* Barra lateral (desktop) */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r border-ink/8 bg-white/70 backdrop-blur lg:flex">
        <div className="flex items-center gap-2.5 px-5 pb-4 pt-5">
          {est.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={est.logo_url} alt="" className="h-10 w-10 rounded-xl object-cover" />
          ) : (
            <BrandMark size={40} />
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold leading-tight text-ink">{est.name}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-ink/45">
              <span
                className={cn('inline-block h-1.5 w-1.5 rounded-full', est.is_published && access.allowed ? 'bg-sage' : 'bg-amber-500')}
              />
              {est.is_published && access.allowed ? 'Página publicada' : est.is_published ? 'Publicação pausada' : 'Rascunho'}
              <span className="text-ink/25">·</span>
              {access.plan_name}
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
          {SECTIONS.map((section) => (
            <div key={section.title}>
              <p className="mb-1.5 px-3 text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink/35">{section.title}</p>
              <div className="space-y-0.5">{section.items.map((item) => renderLink(item))}</div>
            </div>
          ))}
        </nav>

        <div className="border-t border-ink/8 p-3">
          {est.is_published && !blocked && (
            <a
              href={`/e/${est.slug}`}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary mb-2 w-full justify-between text-[13px]"
            >
              Ver página pública
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          )}
          <p className="truncate px-2 pb-1 text-[11px] text-ink/45" title={userEmail ?? ''}>{userEmail}</p>
          <LogoutButton />
        </div>
      </aside>

      {/* Cabeçalho mobile */}
      <div className="no-print sticky top-0 z-30 border-b border-ink/8 bg-white/85 backdrop-blur lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            {est.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={est.logo_url} alt="" className="h-8 w-8 rounded-lg object-cover" />
            ) : (
              <BrandMark size={32} />
            )}
            <span className="truncate text-sm font-extrabold text-ink">{est.name}</span>
          </div>
          <div className="flex items-center gap-1">
            {est.is_published && !blocked && (
              <a href={`/e/${est.slug}`} target="_blank" rel="noreferrer" className="btn-ghost px-2" aria-label="Ver página pública">
                <ExternalLink size={17} aria-hidden="true" />
              </a>
            )}
            <form action="/auth/signout" method="post">
              <button type="submit" className="btn-ghost px-2.5 text-xs" data-testid="logout-mobile">Sair</button>
            </form>
          </div>
        </div>
        <nav className="flex gap-1.5 overflow-x-auto px-3 pb-2.5" aria-label="Navegação do painel">
          {SECTIONS.flatMap((s) => s.items).map((item) => renderLink(item, true))}
        </nav>
      </div>

      {/* Conteúdo */}
      <div className="lg:pl-[264px]">
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {blocked ? (
            <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900">
              <p className="font-bold">Acesso bloqueado por falta de pagamento.</p>
              <p className="mt-0.5 text-red-800/80">
                Seus dados e agendamentos estão preservados. Regularize a assinatura abaixo para reativar o painel e a página
                pública.
              </p>
            </div>
          ) : access.phase === 'grace' ? (
            <div className="mb-6 flex flex-col gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-bold">Assinatura vencida — você está no período de tolerância.</p>
                <p className="mt-0.5 text-amber-800/85">
                  Regularize até{' '}
                  <strong>{access.grace_until ? formatDateKey(dateKeyInTz(access.grace_until, est.timezone)) : '—'}</strong> para
                  não ter o acesso bloqueado. Seus dados permanecem salvos.
                </p>
              </div>
              <Link href="/painel/assinatura" className="btn-primary btn-sm shrink-0">Pagar agora</Link>
            </div>
          ) : access.phase === 'trialing' && trialDaysLeft !== null && trialDaysLeft <= 14 ? (
            <div className="mb-6 flex flex-col gap-2 rounded-2xl border border-plum/20 bg-white px-5 py-4 text-sm sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-bold text-ink">
                  Seu teste grátis termina em {Math.max(0, trialDaysLeft)} {Math.max(0, trialDaysLeft) === 1 ? 'dia' : 'dias'}.
                </p>
                <p className="mt-0.5 text-ink/60">Escolha um plano para continuar sem interrupção. Após o vencimento há 2 dias de tolerância.</p>
              </div>
              <Link href="/painel/assinatura" className="btn-secondary btn-sm shrink-0">Ver planos</Link>
            </div>
          ) : null}

          {!blocked && !est.onboarding_completed_at && !pathname.startsWith('/painel/onboarding') && !pathname.startsWith('/painel/configuracoes') && (
            <div className="mb-6 flex flex-col gap-2 rounded-2xl border border-copper/30 bg-copper/10 px-5 py-4 text-sm text-[#6d4128] sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-bold">Falta pouco para sua página ficar pronta.</p>
                <p className="mt-0.5 opacity-80">Siga o guia de configuração: identidade visual, serviços, equipe e horários.</p>
              </div>
              <Link href="/painel/onboarding" className="btn-secondary btn-sm shrink-0">Continuar configuração</Link>
            </div>
          )}

          {children}
        </main>
      </div>
    </div>
  );
}
