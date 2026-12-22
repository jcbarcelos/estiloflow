import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  CreditCard,
  Crown,
  History,
  Lock,
  Minus,
  ShieldCheck,
  Sparkles,
  Timer,
  Wallet,
} from 'lucide-react';
import { AccessPhaseBadge } from '@/components/AppointmentBits';
import { SubmitButton } from '@/components/SubmitButton';
import { Badge, Notice, PageHeader, SectionCard, cn } from '@/components/ui';
import { ESSENCIAL_MARKETING_FEATURES, FEATURE_LABELS } from '@/lib/constants';
import { daysUntil, formatDateKey, formatDateTime } from '@/lib/datetime';
import { noticeParams } from '@/lib/errors';
import { formatBRL } from '@/lib/format';
import { requireOwnerPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import type { FeatureKey, Plan } from '@/lib/types';
import { changePlanAction, startPaymentAction } from './actions';

export const metadata = { title: 'Assinatura' };

interface InvoiceRow {
  id: string;
  description: string;
  amount_cents: number;
  status: 'pending' | 'paid' | 'overdue' | 'canceled';
  due_date: string;
  paid_at: string | null;
  period_start: string | null;
  period_end: string | null;
  checkout_url: string | null;
  asaas_payment_id: string | null;
  attempt: number;
  created_at: string;
  plan_id: string;
}

const FEATURE_KEYS: FeatureKey[] = ['finance', 'inventory', 'club', 'crm'];

const INVOICE_STATUS: Record<string, { label: string; tone: 'amber' | 'sage' | 'red' | 'neutral' }> = {
  pending: { label: 'Aguardando pagamento', tone: 'amber' },
  paid: { label: 'Paga', tone: 'sage' },
  overdue: { label: 'Vencida', tone: 'red' },
  canceled: { label: 'Cancelada', tone: 'neutral' },
};

function dateOnly(iso: string | null | undefined): string {
  if (!iso) return '—';
  return formatDateKey(iso.slice(0, 10), { day: '2-digit', month: 'short', year: 'numeric' });
}

function trialLabel(days: number): string {
  if (days <= 0) return '';
  if (days % 30 === 0 && days >= 30) {
    const months = days / 30;
    return `${months} ${months === 1 ? 'mês' : 'meses'} de teste grátis no primeiro cadastro`;
  }
  return `${days} ${days === 1 ? 'dia' : 'dias'} de teste grátis no primeiro cadastro`;
}

export default async function AssinaturaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { estId, membership } = await requireOwnerPage({ allowBlocked: true });
  const sp = await searchParams;
  const { error, ok } = noticeParams(sp);
  const access = membership.access;
  const tz = membership.establishment.timezone;
  const supabase = await createClient();

  const [{ data: plansData }, { data: invoicesData }] = await Promise.all([
    supabase
      .from('plans')
      .select('id,slug,name,description,price_cents,trial_days,grace_days,features,is_active,sort_order')
      .eq('is_active', true)
      .order('sort_order')
      .order('price_cents'),
    supabase
      .from('billing_invoices')
      .select('id,description,amount_cents,status,due_date,paid_at,period_start,period_end,checkout_url,asaas_payment_id,attempt,created_at,plan_id')
      .eq('establishment_id', estId)
      .order('created_at', { ascending: false })
      .limit(24),
  ]);

  const plans = (plansData ?? []) as Plan[];
  const invoices = (invoicesData ?? []) as InvoiceRow[];
  const pending = invoices.find((i) => i.status === 'pending');
  const premiumPlan = plans.find((p) => p.slug === 'premium');
  const blocked = !access.allowed;
  const graceDays = access.grace_days ?? 2;

  const requestedFeature = typeof sp.recurso === 'string' && sp.recurso in FEATURE_LABELS ? (sp.recurso as FeatureKey) : null;
  const trialEnds = access.trial_ends_at ?? null;
  const trialDaysLeft = trialEnds ? daysUntil(trialEnds) : null;

  return (
    <div data-testid="assinatura-page">
      <PageHeader
        eyebrow="Assinatura"
        title="Seu plano e sua cobrança"
        subtitle="Escolha o plano ideal, acompanhe o período de teste e pague com segurança. Seus dados e agendamentos nunca são apagados por falta de pagamento — apenas o acesso fica temporariamente pausado."
      />

      <Notice error={error} ok={ok} className="mb-5" />

      {requestedFeature && !access.features[requestedFeature] && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-plum/20 bg-plum/[0.04] px-5 py-4 text-sm" data-testid="upsell-banner">
          <Lock size={18} className="mt-0.5 shrink-0 text-plum" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-bold text-ink">{FEATURE_LABELS[requestedFeature].name} faz parte do plano Premium</p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-ink/60">
              {FEATURE_LABELS[requestedFeature].description}{' '}
              {premiumPlan
                ? `Faça upgrade para o Premium por ${formatBRL(premiumPlan.price_cents)}/mês e libere este e outros recursos avançados.`
                : 'Faça upgrade para o Premium para liberar este recurso.'}
            </p>
          </div>
        </div>
      )}

      {blocked && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900" data-testid="blocked-banner">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-bold">Acesso bloqueado por falta de pagamento</p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-red-800/85">
              O período de tolerância terminou. O painel e a página pública ficaram pausados, mas <strong>todos os seus dados,
              clientes e agendamentos estão preservados</strong>. Confirme o pagamento abaixo para reativar tudo na hora.
            </p>
          </div>
        </div>
      )}

      {/* Situação atual */}
      <section className="card overflow-hidden" data-testid="access-card">
        <div
          className={cn(
            'flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between',
            blocked ? 'bg-red-50/60' : access.phase === 'grace' ? 'bg-amber-50/70' : 'bg-mist/40',
          )}
        >
          <div className="flex items-start gap-3.5">
            <span
              className={cn(
                'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl',
                blocked ? 'bg-red-100 text-red-700' : access.phase === 'grace' ? 'bg-amber-100 text-amber-800' : 'bg-plum/10 text-plum',
              )}
            >
              {blocked ? <Lock size={22} aria-hidden="true" /> : access.phase === 'grace' ? <Timer size={22} aria-hidden="true" /> : <ShieldCheck size={22} aria-hidden="true" />}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold text-ink" data-testid="current-plan-name">{access.plan_name}</h2>
                <AccessPhaseBadge phase={access.phase} />
                <span className="text-sm font-bold text-ink/55">{formatBRL(access.price_cents)}/mês</span>
              </div>
              <p className="mt-1 text-sm leading-relaxed text-ink/60" data-testid="access-summary">
                {access.phase === 'trialing' && (
                  <>
                    Você está no período de teste gratuito
                    {trialEnds ? (
                      <>
                        {' '}até <strong>{formatDateTime(trialEnds, tz).replace(',', '')}</strong>
                        {trialDaysLeft !== null ? ` (${Math.max(0, trialDaysLeft)} ${Math.max(0, trialDaysLeft) === 1 ? 'dia restante' : 'dias restantes'})` : ''}.
                      </>
                    ) : (
                      '.'
                    )}{' '}
                    Ao final do teste, escolha e pague um plano para continuar. Não há cobrança automática.
                  </>
                )}
                {access.phase === 'active' && (
                  <>
                    Assinatura em dia. O próximo período vai até{' '}
                    <strong>{formatDateTime(access.current_period_end ?? '', tz).replace(',', '')}</strong>.
                  </>
                )}
                {access.phase === 'grace' && (
                  <>
                    O período pago terminou em {formatDateTime(access.current_period_end ?? '', tz).replace(',', '')}. Você tem até{' '}
                    <strong>{formatDateTime(access.grace_until ?? '', tz).replace(',', '')}</strong> (tolerância de {graceDays} dias) para
                    regularizar antes do bloqueio.
                  </>
                )}
                {access.phase === 'blocked' && (
                  <>
                    A assinatura está bloqueada desde {formatDateTime(access.grace_until ?? '', tz).replace(',', '')}. Regularize o pagamento
                    para reativar o painel e a página pública.
                  </>
                )}
                {access.phase === 'canceled' && (
                  <>A assinatura foi cancelada. Confirme um pagamento para reativar o acesso ao painel e à página pública.</>
                )}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-2 sm:items-end">
            {pending ? (
              <Link href={`/painel/assinatura/pagar/${pending.id}`} className="btn-primary" data-testid="pay-pending-link">
                <CreditCard size={16} aria-hidden="true" /> Pagar fatura pendente
              </Link>
            ) : (
              <form action={startPaymentAction}>
                <SubmitButton pendingLabel="Gerando cobrança…" data-testid="pay-now">
                  <CreditCard size={16} aria-hidden="true" />
                  {access.phase === 'trialing'
                    ? 'Assinar plano agora'
                    : access.phase === 'active'
                      ? 'Antecipar renovação'
                      : blocked || access.phase === 'canceled'
                        ? 'Pagar e reativar'
                        : 'Regularizar pagamento'}
                </SubmitButton>
              </form>
            )}
            {pending && (
              <p className="text-center text-[11px] text-ink/50 sm:text-right">
                Fatura de {formatBRL(pending.amount_cents)} · vence em {formatDateKey(pending.due_date, { day: '2-digit', month: '2-digit' })}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Planos */}
      <div className="mt-8">
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">Planos disponíveis</h2>
            <p className="mt-0.5 text-sm text-ink/55">Você pode mudar de plano quando quiser. A troca vale para as próximas cobranças.</p>
          </div>
          {premiumPlan && access.features.finance !== true && (
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink/50">
              <Sparkles size={13} className="text-copper" aria-hidden="true" />
              Experimente o Premium durante o teste grátis
            </p>
          )}
        </div>

        <div className="grid gap-5 lg:grid-cols-2" data-testid="plans-grid">
          {plans.map((plan) => {
            const isCurrent = plan.slug === access.plan_slug;
            const isPremium = plan.slug === 'premium' || FEATURE_KEYS.some((k) => plan.features[k]);
            const monthly = plan.price_cents;
            return (
              <article
                key={plan.id}
                className={cn(
                  'card relative flex flex-col overflow-hidden p-6',
                  isCurrent && 'border-plum/40 ring-2 ring-plum/20',
                  !isCurrent && isPremium && 'border-gold/35',
                )}
                data-testid={`plan-card-${plan.slug}`}
              >
                {isPremium && (
                  <span className="absolute right-0 top-0 inline-flex items-center gap-1 rounded-bl-xl bg-gold/25 px-3 py-1 text-[10px] font-extrabold uppercase tracking-widest text-[#7a5a14]">
                    <Crown size={11} aria-hidden="true" /> Mais completo
                  </span>
                )}
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-2xl font-semibold text-ink">{plan.name}</h3>
                    {isCurrent && <Badge tone="plum">Seu plano atual</Badge>}
                  </div>
                  <p className="mt-1.5 min-h-[40px] text-sm leading-relaxed text-ink/55">{plan.description}</p>
                  <p className="mt-4 flex items-baseline gap-1.5">
                    <span className="font-display text-[34px] font-semibold leading-none tracking-tight text-ink">{formatBRL(monthly)}</span>
                    <span className="text-sm font-semibold text-ink/45">/mês</span>
                  </p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink/50">
                    {plan.trial_days > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Timer size={12} aria-hidden="true" />
                        {trialLabel(plan.trial_days)}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock size={12} aria-hidden="true" />
                      Tolerância de {plan.grace_days} dias após o vencimento
                    </span>
                  </p>

                  <ul className="mt-5 space-y-2 text-sm">
                    {ESSENCIAL_MARKETING_FEATURES.slice(0, isPremium ? 3 : 8).map((label) => (
                      <li key={label} className="flex items-start gap-2 text-ink/70">
                        <Check size={15} className="mt-0.5 shrink-0 text-sage" aria-hidden="true" />
                        <span>{label}</span>
                      </li>
                    ))}
                    {FEATURE_KEYS.map((key) => {
                      const included = Boolean(plan.features[key]);
                      if (!isPremium && !included) {
                        return (
                          <li key={key} className="flex items-start gap-2 text-ink/35">
                            <Minus size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                            <span className="line-through decoration-ink/20">{FEATURE_LABELS[key].name}</span>
                          </li>
                        );
                      }
                      return (
                        <li key={key} className="flex items-start gap-2 text-ink/70">
                          {included ? (
                            <Check size={15} className="mt-0.5 shrink-0 text-sage" aria-hidden="true" />
                          ) : (
                            <Minus size={15} className="mt-0.5 shrink-0 text-ink/30" aria-hidden="true" />
                          )}
                          <span className={included ? undefined : 'text-ink/40'}>
                            {FEATURE_LABELS[key].name}
                            {included && <span className="block text-xs text-ink/45">{FEATURE_LABELS[key].description}</span>}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="mt-6 border-t border-ink/6 pt-4">
                  {isCurrent ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-bold text-plum">
                        <CheckCircle2 size={16} aria-hidden="true" /> Plano ativo
                      </span>
                      {access.phase === 'trialing' && (
                        <span className="text-xs text-ink/50">Teste grátis em andamento</span>
                      )}
                    </div>
                  ) : (
                    <form action={changePlanAction} data-testid={`change-plan-form-${plan.slug}`}>
                      <input type="hidden" name="plan_slug" value={plan.slug} />
                      <SubmitButton
                        pendingLabel="Alterando plano…"
                        variant={isPremium ? 'primary' : 'secondary'}
                        confirm={`Mudar para o plano ${plan.name} (${formatBRL(monthly)}/mês)? As cobranças futuras seguirão o novo plano e faturas pendentes do plano anterior serão canceladas.`}
                        data-testid={`change-plan-${plan.slug}`}
                      >
                        {isCurrent ? 'Plano atual' : access.plan_slug === 'premium' && !isPremium ? 'Mudar para o Essencial' : `Escolher ${plan.name}`}
                        <ArrowRight size={15} aria-hidden="true" />
                      </SubmitButton>
                    </form>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Como funciona a cobrança */}
      <SectionCard title="Como funciona o teste e a cobrança" className="mt-8">
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              icon: Timer,
              title: '1. Teste gratuito',
              text: 'No primeiro cadastro do CPF/CNPJ você usa todos os recursos do plano escolhido por 3 meses, sem pagar nada. O teste é concedido uma única vez por CPF/CNPJ.',
            },
            {
              icon: Wallet,
              title: '2. Escolha e pague',
              text: 'Antes do teste terminar (ou a cada renovação mensal), gere sua cobrança Pix e confirme o pagamento. Não há cobrança automática sem sua autorização.',
            },
            {
              icon: ShieldCheck,
              title: '3. Tolerância e bloqueio',
              text: `Após o vencimento você ainda tem ${graceDays} dias de tolerância com acesso completo. Depois disso, o painel e a página pública são pausados até o pagamento — seus dados continuam salvos.`,
            },
          ].map((step) => (
            <div key={step.title} className="rounded-2xl bg-mist/60 p-4">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-plum shadow-soft">
                <step.icon size={17} aria-hidden="true" />
              </span>
              <p className="mt-2.5 text-sm font-extrabold text-ink">{step.title}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-ink/55">{step.text}</p>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Histórico de faturas */}
      <SectionCard
        title="Histórico de faturas"
        description="Últimas 24 faturas da assinatura. Faturas pendentes podem ser pagas pelo botão ao lado."
        className="mt-6"
      >
        {invoices.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-ink/15 bg-mist/40 px-4 py-8 text-center text-sm text-ink/50" data-testid="invoices-empty">
            <History size={20} className="mx-auto mb-2 text-ink/30" aria-hidden="true" />
            Nenhuma fatura emitida ainda. Durante o teste gratuito não há cobranças.
          </div>
        ) : (
          <ul className="space-y-2" data-testid="invoices-list">
            {invoices.map((inv) => {
              const meta = INVOICE_STATUS[inv.status] ?? INVOICE_STATUS.canceled;
              return (
                <li
                  key={inv.id}
                  className={cn('flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink/8 px-4 py-3', inv.status === 'canceled' && 'opacity-60')}
                  data-testid={`invoice-item-${inv.id}`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-bold text-ink">{inv.description}</p>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-ink/50">
                      {formatBRL(inv.amount_cents)} · vence em {dateOnly(inv.due_date)}
                      {inv.paid_at ? ` · paga em ${formatDateTime(inv.paid_at, tz).replace(',', '')}` : ''}
                      {inv.period_start && inv.period_end ? ` · período ${dateOnly(inv.period_start)} a ${dateOnly(inv.period_end)}` : ''}
                      {inv.attempt > 1 ? ` · tentativa ${inv.attempt}` : ''}
                    </p>
                  </div>
                  {inv.status === 'pending' && (
                    <Link href={`/painel/assinatura/pagar/${inv.id}`} className="btn-secondary btn-sm shrink-0" data-testid={`invoice-pay-${inv.id}`}>
                      <CreditCard size={14} aria-hidden="true" /> Pagar
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-4 text-xs leading-relaxed text-ink/45">
          O pagamento é confirmado apenas pelo servidor após validação do provedor (Asaas). Se você acabou de pagar e o status ainda
          não mudou, aguarde alguns instantes e <Link href="/painel/assinatura" className="link">atualize a página</Link>.
        </p>
      </SectionCard>
    </div>
  );
}
