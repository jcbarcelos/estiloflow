import Link from 'next/link';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  Crown,
  ListOrdered,
  Plus,
  Scissors,
  Sparkles,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react';
import { PageHeader, Stat, EmptyState, Badge } from '@/components/ui';
import { StatusBadge } from '@/components/AppointmentBits';
import { requireOwnerPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { dayRangeUtc, daysUntil, formatDateKey, formatDateShort, formatTime, todayKey } from '@/lib/datetime';
import { formatBRL, fullName } from '@/lib/format';
import { formatPhone } from '@/lib/validation';

export const metadata = { title: 'Visão geral' };

interface ApptLite {
  id: string;
  starts_at: string;
  ends_at: string;
  status: string;
  service_name: string;
  price_cents: number;
  covered_by_club: boolean;
  source: string;
  clients: { name: string } | null;
  professionals: { first_name: string; last_name: string } | null;
}

export default async function PainelHome() {
  const { estId, membership } = await requireOwnerPage();
  const supabase = await createClient();
  const access = membership.access;
  const { data: est } = await supabase
    .from('establishments')
    .select('name,slug,timezone,is_published,onboarding_completed_at,logo_url')
    .eq('id', estId)
    .single();
  if (!est) return null;
  const tz: string = est.timezone;
  const today = todayKey(tz);
  const { startIso, endIso } = dayRangeUtc(today, tz);

  const [
    todayAppts,
    upcoming,
    clientsCount,
    servicesCount,
    profsCount,
    hoursCount,
    paymentsCount,
    queueCount,
    onboardingAppts,
  ] = await Promise.all([
    supabase
      .from('appointments')
      .select('id,starts_at,ends_at,status,service_name,price_cents,covered_by_club,source,clients(name),professionals(first_name,last_name)')
      .eq('establishment_id', estId)
      .gte('starts_at', startIso)
      .lt('starts_at', endIso)
      .order('starts_at'),
    supabase
      .from('appointments')
      .select('id,starts_at,service_name,clients(name),professionals(first_name,last_name)')
      .eq('establishment_id', estId)
      .eq('status', 'scheduled')
      .gte('starts_at', new Date().toISOString())
      .order('starts_at', { ascending: true })
      .limit(5),
    supabase.from('clients').select('id', { count: 'exact', head: true }).eq('establishment_id', estId),
    supabase.from('services').select('id', { count: 'exact', head: true }).eq('establishment_id', estId).eq('active', true),
    supabase.from('professionals').select('id', { count: 'exact', head: true }).eq('establishment_id', estId).eq('active', true),
    supabase.from('business_hours').select('id', { count: 'exact', head: true }).eq('establishment_id', estId),
    supabase.from('payment_methods').select('id', { count: 'exact', head: true }).eq('establishment_id', estId).eq('active', true),
    supabase.from('queue_entries').select('id', { count: 'exact', head: true }).eq('establishment_id', estId).in('status', ['waiting', 'in_service']),
    supabase.from('appointments').select('id', { count: 'exact', head: true }).eq('establishment_id', estId),
  ]);

  const todays = (todayAppts.data ?? []) as unknown as ApptLite[];
  const activeToday = todays.filter((a) => a.status === 'scheduled');
  const completedToday = todays.filter((a) => a.status === 'completed');
  const nextUp = (upcoming.data ?? []) as unknown as Array<{
    id: string;
    starts_at: string;
    service_name: string;
    clients: { name: string } | null;
    professionals: { first_name: string; last_name: string } | null;
  }>;

  let todayRevenue = 0;
  if (access.features.finance) {
    const { data: entries } = await supabase
      .from('finance_entries')
      .select('amount_cents')
      .eq('establishment_id', estId)
      .eq('type', 'income')
      .eq('occurred_on', today);
    todayRevenue = (entries ?? []).reduce((sum, e) => sum + (e.amount_cents as number), 0);
  }

  const trialDaysLeft = access.phase === 'trialing' && access.trial_ends_at ? Math.max(0, daysUntil(access.trial_ends_at) ?? 0) : null;

  const checklist = [
    { ok: Boolean(est.logo_url), label: 'Logotipo e cores do estabelecimento', href: '/painel/configuracoes' },
    { ok: (hoursCount.count ?? 0) > 0, label: 'Horários de funcionamento', href: '/painel/horarios' },
    { ok: (servicesCount.count ?? 0) > 0, label: 'Pelo menos um serviço ativo', href: '/painel/servicos' },
    { ok: (profsCount.count ?? 0) > 0, label: 'Pelo menos um profissional com turnos', href: '/painel/equipe' },
    { ok: (paymentsCount.count ?? 0) > 0, label: 'Formas de pagamento aceitas', href: '/painel/configuracoes' },
    { ok: Boolean(est.is_published), label: 'Publicar a página pública', href: '/painel/configuracoes' },
  ];
  const doneCount = checklist.filter((c) => c.ok).length;
  const firstPending = checklist.find((c) => !c.ok);
  const onboardingDone = Boolean(est.onboarding_completed_at);

  return (
    <div data-testid="dashboard">
      <PageHeader
        eyebrow={formatDateKey(today, { weekday: 'long', day: 'numeric', month: 'long' })}
        title={`Olá, ${est.name}`}
        subtitle="Este é o resumo do seu negócio hoje. Os agendamentos confirmados pela página pública, painel ou modo profissional aparecem aqui em tempo real."
        actions={
          <>
            <Link href="/painel/agenda?novo=1" className="btn-primary">
              <Plus size={16} aria-hidden="true" /> Novo agendamento
            </Link>
            <Link href="/painel/fila" className="btn-secondary">
              <ListOrdered size={16} aria-hidden="true" /> Abrir fila
            </Link>
          </>
        }
      />

      {/* Cartões de destaque */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Agendamentos hoje"
          value={activeToday.length}
          hint={`${completedToday.length} concluído(s) · ${todays.length} no total`}
          tone="plum"
        />
        <Stat label="Clientes cadastrados" value={clientsCount.count ?? 0} hint="Histórico fica salvo mesmo sem conta" />
        <Stat
          label={access.features.finance ? 'Receita de hoje' : 'Receita de hoje (Premium)'}
          value={access.features.finance ? formatBRL(todayRevenue) : '🔒'}
          hint={access.features.finance ? 'Lançada ao concluir cada atendimento' : 'Disponível no plano Premium'}
          tone="sage"
        />
        <Stat
          label={trialDaysLeft !== null ? 'Dias restantes de teste' : 'Próxima cobrança'}
          value={
            trialDaysLeft !== null
              ? trialDaysLeft
              : access.current_period_end
                ? formatDateShort(access.current_period_end.slice(0, 10))
                : access.phase === 'blocked'
                  ? 'Bloqueado'
                  : '—'
          }
          hint={
            trialDaysLeft !== null
              ? `Teste vai até ${access.trial_ends_at ? formatDateKey(access.trial_ends_at.slice(0, 10)) : '—'}`
              : `Plano ${access.plan_name} · ${formatBRL(access.price_cents)}/mês`
          }
          tone="copper"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
        {/* Agenda de hoje */}
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-ink/6 px-5 py-4">
            <div>
              <h2 className="text-[15px] font-bold text-ink">Agenda de hoje</h2>
              <p className="text-[13px] text-ink/50">{formatDateKey(today, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            </div>
            <Link href="/painel/agenda" className="btn-secondary btn-sm">
              Ver agenda <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
          <div className="p-5">
            {todays.length === 0 ? (
              <EmptyState
                title="Nenhum agendamento para hoje"
                description="Compartilhe sua página pública ou crie uma marcação manual para começar o dia."
                action={
                  <Link href="/painel/agenda?novo=1" className="btn-primary btn-sm">
                    <Plus size={14} aria-hidden="true" /> Criar agendamento
                  </Link>
                }
              />
            ) : (
              <ul className="space-y-2">
                {todays.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 rounded-xl border border-ink/6 px-3 py-2.5">
                    <span className="w-12 shrink-0 text-sm font-extrabold tabular-nums text-ink">{formatTime(a.starts_at, tz)}</span>
                    <span
                      className="h-9 w-1 shrink-0 rounded-full"
                      style={{ backgroundColor: a.status === 'scheduled' ? '#5B2A4E' : a.status === 'completed' ? '#5F7F6E' : '#D4A853' }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-ink">{a.clients?.name ?? 'Cliente'}</p>
                      <p className="truncate text-xs text-ink/50">
                        {a.service_name} · {a.professionals ? fullName(a.professionals.first_name, a.professionals.last_name) : '—'}
                      </p>
                    </div>
                    <div className="hidden shrink-0 items-center gap-2 sm:flex">
                      {a.covered_by_club && <Badge tone="gold"><Crown size={11} aria-hidden="true" /> Clube</Badge>}
                      <StatusBadge status={a.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Próximos e atalhos */}
        <div className="space-y-6">
          <section className="card overflow-hidden">
            <div className="border-b border-ink/6 px-5 py-4">
              <h2 className="text-[15px] font-bold text-ink">Próximos agendamentos</h2>
              <p className="text-[13px] text-ink/50">Confirmados a partir de agora</p>
            </div>
            <div className="p-5">
              {nextUp.length === 0 ? (
                <p className="text-sm text-ink/50">Nenhum agendamento futuro no momento.</p>
              ) : (
                <ul className="space-y-3">
                  {nextUp.map((a) => (
                    <li key={a.id} className="flex items-start gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-plum/8 text-plum">
                        <CalendarDays size={16} aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-ink">{a.clients?.name ?? 'Cliente'}</p>
                        <p className="truncate text-xs text-ink/50">{a.service_name}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-xs font-extrabold text-ink">{formatDateShort(todayKey(tz) <= a.starts_at.slice(0, 10) ? a.starts_at.slice(0, 10) : a.starts_at.slice(0, 10))}</p>
                        <p className="text-xs text-ink/50">{formatTime(a.starts_at, tz)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="card p-5">
            <h2 className="text-[15px] font-bold text-ink">Atalhos</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[
                { href: '/painel/clientes', label: 'Clientes', icon: Users },
                { href: '/painel/servicos', label: 'Serviços', icon: Scissors },
                { href: '/painel/equipe', label: 'Equipe', icon: UserCog },
                { href: '/painel/financeiro', label: 'Financeiro', icon: Wallet },
                { href: '/painel/clube', label: 'Clube', icon: Crown },
                { href: '/painel/fila', label: 'Fila', icon: ListOrdered },
              ].map((q) => (
                <Link
                  key={q.href}
                  href={q.href}
                  className="flex items-center gap-2 rounded-xl border border-ink/8 bg-white px-3 py-2.5 text-[13px] font-bold text-ink transition hover:border-plum/30 hover:bg-plum/4"
                >
                  <q.icon size={15} className="text-plum" aria-hidden="true" />
                  {q.label}
                </Link>
              ))}
            </div>
            <div className="mt-4 rounded-xl bg-mist px-4 py-3 text-xs leading-relaxed text-ink/55">
              <strong className="text-ink/75">Fila de espera:</strong>{' '}
              {queueCount.count && queueCount.count > 0 ? `${queueCount.count} pessoa(s) aguardando ou em atendimento.` : 'ninguém aguardando agora.'}
            </div>
          </section>
        </div>
      </div>

      {/* Checklist de configuração */}
      {!onboardingDone && (
        <section className="mt-6 card p-5 sm:p-6" data-testid="setup-checklist">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles size={17} className="text-copper" aria-hidden="true" />
                <h2 className="text-[15px] font-bold text-ink">Coloque sua página no ar</h2>
                <Badge tone="copper">{doneCount}/{checklist.length}</Badge>
              </div>
              <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-ink/55">
                Siga o guia de configuração. Você pode concluir cada etapa no seu ritmo — nada é publicado antes de você apertar
                o botão.
              </p>
            </div>
            {firstPending && (
              <Link href={firstPending.href} className="btn-primary btn-sm shrink-0">
                Próxima etapa <ArrowRight size={14} aria-hidden="true" />
              </Link>
            )}
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {checklist.map((c) => (
              <Link
                key={c.label}
                href={c.href}
                className="flex items-center gap-2.5 rounded-xl border border-ink/8 px-3.5 py-3 text-[13px] font-semibold transition hover:border-plum/25 hover:bg-plum/4"
              >
                {c.ok ? (
                  <CheckCircle2 size={18} className="shrink-0 text-sage" aria-hidden="true" />
                ) : (
                  <Circle size={18} className="shrink-0 text-ink/25" aria-hidden="true" />
                )}
                <span className={c.ok ? 'text-ink/55 line-through decoration-ink/20' : 'text-ink'}>{c.label}</span>
              </Link>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <Link href="/painel/onboarding" className="btn-secondary btn-sm">
              Abrir guia de configuração <ArrowRight size={14} aria-hidden="true" />
            </Link>
            {firstPending && (
              <span className="inline-flex items-center gap-1.5 text-xs text-ink/45">
                <Clock size={13} aria-hidden="true" /> Leva menos de 10 minutos
              </span>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
