import Link from 'next/link';
import type { ReactNode } from 'react';
import { errorMessage, okMessage } from '@/lib/errors';

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/** Marca do produto: tesoura estilizada dentro de um selo. */
export function BrandMark({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" className={className}>
      <rect width="40" height="40" rx="12" fill="#5B2A4E" />
      <circle cx="14" cy="26" r="4.2" stroke="#FAF7F2" strokeWidth="2" />
      <circle cx="26" cy="26" r="4.2" stroke="#FAF7F2" strokeWidth="2" />
      <path d="M16.4 22.6 27 8.5M23.6 22.6 13 8.5" stroke="#C98B6B" strokeWidth="2" strokeLinecap="round" />
      <circle cx="20" cy="17.4" r="1.6" fill="#D4A853" />
    </svg>
  );
}

export function Brand({ className = '', compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <BrandMark size={34} />
      {!compact && (
        <span className="font-display text-[22px] font-bold tracking-tight text-ink">
          Estilo<span className="text-plum">Flow</span>
        </span>
      )}
    </span>
  );
}

export function Notice({
  error,
  ok,
  className = '',
}: {
  error?: string | null;
  ok?: string | null;
  className?: string;
}) {
  if (!error && !ok) return null;
  if (error) {
    return (
      <div
        role="alert"
        className={cn(
          'flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800',
          className,
        )}
      >
        <span aria-hidden="true" className="mt-0.5 inline-block h-2 w-2 shrink-0 rounded-full bg-red-500" />
        <span>{errorMessage(error)}</span>
      </div>
    );
  }
  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-2.5 rounded-xl border border-sage/25 bg-sage/10 px-4 py-3 text-sm font-medium text-[#2f4a3c]',
        className,
      )}
    >
      <span aria-hidden="true" className="mt-0.5 inline-block h-2 w-2 shrink-0 rounded-full bg-sage" />
      <span>{okMessage(ok)}</span>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  eyebrow?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-1.5">{eyebrow}</div>}
        <h1 className="panel-title">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink/55">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

type BadgeTone = 'neutral' | 'plum' | 'sage' | 'amber' | 'red' | 'gold' | 'copper';

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-ink/6 text-ink/65',
  plum: 'bg-plum/10 text-plum',
  sage: 'bg-sage/15 text-[#335647]',
  amber: 'bg-amber-100 text-amber-800',
  red: 'bg-red-100 text-red-700',
  gold: 'bg-gold/20 text-[#7a5a14]',
  copper: 'bg-copper/15 text-[#8a5335]',
};

export function Badge({ tone = 'neutral', children, className = '' }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return <span className={cn('badge', BADGE_TONES[tone], className)}>{children}</span>;
}

export function Stat({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: 'default' | 'plum' | 'sage' | 'copper';
}) {
  const accent =
    tone === 'plum' ? 'text-plum' : tone === 'sage' ? 'text-[#3c6452]' : tone === 'copper' ? 'text-[#9a5e3e]' : 'text-ink';
  return (
    <div className="card p-5">
      <div className="text-[11px] font-bold uppercase tracking-wider text-ink/45">{label}</div>
      <div className={cn('mt-2 font-display text-[28px] font-semibold leading-none tracking-tight', accent)}>{value}</div>
      {hint && <div className="mt-2 text-xs leading-relaxed text-ink/50">{hint}</div>}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-ink/15 bg-white/60 px-6 py-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-plum/8 text-plum">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M12 5v14M5 12h14" strokeLinecap="round" />
        </svg>
      </div>
      <p className="mt-3 text-sm font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-ink/55">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Avatar({
  name,
  src,
  size = 40,
  className = '',
}: {
  name: string;
  src?: string | null;
  size?: number;
  className?: string;
}) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  const ini = parts.length === 0 ? '?' : parts.length === 1 ? parts[0].slice(0, 2).toUpperCase() : `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        width={size}
        height={size}
        className={cn('shrink-0 rounded-full object-cover', className)}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full bg-plum/10 font-bold text-plum', className)}
      style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.34)) }}
      aria-hidden="true"
    >
      {ini}
    </span>
  );
}

export function SectionCard({
  title,
  description,
  actions,
  children,
  className = '',
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('card overflow-hidden', className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/6 px-5 py-4">
          <div>
            {title && <h2 className="text-[15px] font-bold text-ink">{title}</h2>}
            {description && <p className="mt-0.5 text-[13px] leading-relaxed text-ink/50">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function FormActions({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={cn('mt-5 flex flex-wrap items-center gap-2.5', className)}>{children}</div>;
}

/** Cabeçalho de tabela responsiva: em telas pequenas vira cartões. */
export function TableWrap({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={cn('-mx-5 overflow-x-auto px-5', className)}>{children}</div>;
}
