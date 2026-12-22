'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, Layers, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { Brand, cn } from '@/components/ui';
import { LogoutButton } from '@/components/LogoutButton';

const ITEMS = [
  { href: '/admin', label: 'Estabelecimentos', icon: Building2, exact: true },
  { href: '/admin/planos', label: 'Planos e preços', icon: Layers },
];

export function AdminShell({ email, children }: { email: string | null; children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="min-h-screen bg-mist" data-testid="admin-shell">
      <header className="no-print border-b border-ink/8 bg-ink text-sand">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <Link href="/admin" className="flex items-center gap-2.5">
              <Brand className="[&_span]:text-sand" />
              <span className="hidden items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-widest text-copper sm:inline-flex">
                <ShieldCheck size={12} aria-hidden="true" /> Admin
              </span>
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-sand/60 sm:inline">{email}</span>
            <div className="[&_button]:text-sand/80 [&_button:hover]:bg-white/10 [&_button:hover]:text-white">
              <LogoutButton />
            </div>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 px-3 pb-2 sm:px-5" aria-label="Navegação administrativa">
          {ITEMS.map((item) => {
            const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-[13px] font-bold transition',
                  active ? 'bg-white/12 text-white' : 'text-sand/60 hover:bg-white/5 hover:text-white',
                )}
              >
                <item.icon size={16} aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8">{children}</main>
    </div>
  );
}
