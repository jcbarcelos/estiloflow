'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarDays, Home, ListOrdered, UserRound, type LucideIcon } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { BrandMark, cn } from '@/components/ui';
import { LogoutButton } from '@/components/LogoutButton';
import type { AccessState } from '@/lib/types';

const ITEMS: { href: string; label: string; icon: LucideIcon; exact?: boolean }[] = [
  { href: '/profissional', label: 'Início', icon: Home, exact: true },
  { href: '/profissional/agenda', label: 'Minha agenda', icon: CalendarDays },
  { href: '/profissional/fila', label: 'Fila de espera', icon: ListOrdered },
  { href: '/profissional/perfil', label: 'Meu perfil', icon: UserRound },
];

export function ProShell({
  est,
  professionalName,
  photoUrl,
  access,
  themeStyle,
  children,
}: {
  est: { name: string; logo_url: string | null };
  professionalName: string;
  photoUrl: string | null;
  access: AccessState;
  themeStyle: CSSProperties;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const blocked = !access.allowed;

  return (
    <div className="tenant-scope min-h-screen" style={themeStyle} data-testid="pro-shell">
      <header className="no-print border-b border-ink/8 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            {est.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={est.logo_url} alt="" className="h-9 w-9 rounded-xl object-cover" />
            ) : (
              <BrandMark size={36} />
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold leading-tight text-ink">{est.name}</p>
              <p className="text-[11px] font-semibold text-ink/45">Modo profissional · {professionalName}</p>
            </div>
          </div>
          <div className="hidden items-center gap-3 sm:flex">
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoUrl} alt="" className="h-9 w-9 rounded-full object-cover" />
            ) : null}
            <LogoutButton />
          </div>
          <form action="/auth/signout" method="post" className="sm:hidden">
            <button type="submit" className="btn-ghost px-2.5 text-xs" data-testid="logout-mobile">Sair</button>
          </form>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-3 pb-2 sm:px-5" aria-label="Navegação do profissional">
          {ITEMS.map((item) => {
            const active = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                data-testid={`pro-nav-${item.href.split('/').pop() || 'home'}`}
                className={cn(
                  'inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-[13px] font-bold transition',
                  active ? '' : 'text-ink/60 hover:bg-white hover:text-ink',
                )}
                style={active ? { backgroundColor: 'var(--t-primary)', color: 'var(--t-on-primary)' } : undefined}
              >
                <item.icon size={16} aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:py-8">
        {blocked && (
          <div className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-900">
            <p className="font-bold">O estabelecimento está com o acesso suspenso.</p>
            <p className="mt-0.5">Você pode consultar a sua agenda, mas novas marcações e alterações ficam bloqueadas até a regularização.</p>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
