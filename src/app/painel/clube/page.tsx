import Link from 'next/link';
import {
  CalendarClock,
  CheckCircle2,
  Crown,
  Infinity as InfinityIcon,
  Pencil,
  Plus,
  RefreshCw,
  Ticket,
  Trash2,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { SubmitButton } from '@/components/SubmitButton';
import { Badge, EmptyState, Notice, PageHeader, SectionCard, Stat, cn } from '@/components/ui';
import { noticeParams } from '@/lib/errors';
import { formatDateKey, todayKey } from '@/lib/datetime';
import { centsToInput, formatBRL } from '@/lib/format';
import { requireOwnerPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import {
  cancelSubscriptionAction,
  createClubPlanAction,
  createSubscriberAction,
  deleteClubPlanAction,
  renewSubscriptionAction,
  updateClubPlanAction,
} from './actions';

export const metadata = { title: 'Clube de assinaturas' };

interface PlanRow {
  id: string;
  name: string;
  description: string;
  price_cents: number;
  cycle_months: number;
  benefit_type: 'unlimited' | 'credits';
  credits_per_cycle: number | null;
  active: boolean;
  sort_order: number;
}

interface SubRow {
  id: string;
  status: 'active' | 'overdue' | 'canceled';
  started_at: string;
  current_period_start: string;
  current_period_end: string;
  credits_remaining: number | null;
  price_cents: number;
  canceled_at: string | null;
  clients: { id: string; name: string; phone: string | null; email: string | null } | null;
  club_plans: { id: string; name: string; benefit_type: string; cycle_months: number; credits_per_cycle: number | null } | null;
}

interface PaymentRow {
  id: string;
  club_subscription_id: string;
  amount_cents: number;
  paid_at: string;
  period_start: string;
  period_end: string;
  notes: string;
  created_at: string;
}

export default async function ClubePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { estId, membership } = await requireOwnerPage({ feature: 'club' });
  const sp = await searchParams;
  const { error, ok } = noticeParams(sp);
  const supabase = await createClient();

  const [plansRes, planServicesRes, subsRes, paymentsRes, clientsRes, servicesRes] = await Promise.all([
    supabase
      .from('club_plans')
      .select('id,name,description,price_cents,cycle_months,benefit_type,credits_per_cycle,active,sort_order')
      .eq('establishment_id', estId)
      .order('sort_order')
      .order('name'),
    supabase.from('club_plan_services').select('club_plan_id,service_id').eq('establishment_id', estId),
    supabase
      .from('client_club_subscriptions')
      .select(
        'id,status,started_at,current_period_start,current_period_end,credits_remaining,price_cents,canceled_at,clients(id,name,phone,email),club_plans(id,name,benefit_type,cycle_months,credits_per_cycle)',
      )
      .eq('establishment_id', estId)
      .order('created_at', { ascending: false })
      .limit(300),
    supabase
      .from('club_subscription_payments')
      .select('id,club_subscription_id,amount_cents,paid_at,period_start,period_end,notes,created_at')
      .eq('establishment_id', estId)
      .order('created_at', { ascending: false })
      .limit(40),
    supabase.from('clients').select('id,name,phone,email').eq('establishment_id', estId).order('name').limit(500),
    supabase.from('services').select('id,name,active').eq('establishment_id', estId).order('sort_order').order('name'),
  ]);

  const plans = (plansRes.data ?? []) as PlanRow[];
  const planServices = new Map<string, Set<string>>();
  for (const ps of (planServicesRes.data ?? []) as Array<{ club_plan_id: string; service_id: string }>) {
    const set = planServices.get(ps.club_plan_id) ?? new Set<string>();
    set.add(ps.service_id);
    planServices.set(ps.club_plan_id, set);
  }
  const subs = (subsRes.data ?? []) as unknown as SubRow[];
  const payments = (paymentsRes.data ?? []) as PaymentRow[];
  const clients = (clientsRes.data ?? []) as Array<{ id: string; name: string; phone: string | null; email: string | null }>;
  const services = (servicesRes.data ?? []) as Array<{ id: string; name: string; active: boolean }>;
  const servicesById = new Map(services.map((s) => [s.id, s]));

  const tz = membership.establishment.timezone;
  const today = todayKey(tz);
  const activeSubs = subs.filter((s) => s.status === 'active');
  const overdueSubs = subs.filter((s) => s.status === 'overdue');
  const canceledSubs = subs.filter((s) => s.status === 'canceled');
  const openSubs = subs.filter((s) => s.status !== 'canceled');
  const activePlans = plans.filter((p) => p.active);
  const mrr = activeSubs.reduce((sum, s) => sum + s.price_cents, 0);
  const activeSubIds = new Set(openSubs.map((s) => s.id));
  const subById = new Map(subs.map((s) => [s.id, s]));

  return (
    <div data-testid="clube-page">
      <PageHeader
        eyebrow="Clube de assinaturas · Premium"
        title="Clube de assinaturas"
        subtitle="Crie planos mensais (ou trimestrais, semestrais…) com atendimentos ilimitados ou por créditos. Quando um cliente assinante agenda um serviço coberto, o sistema aplica o benefício automaticamente e não gera receita duplicada no financeiro."
      />

      <Notice error={error} ok={ok} className="mb-5" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Planos ativos" value={activePlans.length} hint={`${plans.length} cadastrado(s)`} tone="plum" />
        <Stat label="Assinantes ativos" value={activeSubs.length} hint={`${overdueSubs.length} em atraso`} tone="sage" />
        <Stat label="Receita recorrente" value={formatBRL(mrr)} hint="Soma das mensalidades ativas por ciclo" tone="copper" />
        <Stat label="Cobertos neste ciclo" value={subs.filter((s) => s.status !== 'canceled' && s.current_period_end >= today).length} hint="Assinaturas dentro da vigência" />
      </div>

      {activePlans.length === 0 && (
        <div className="mt-6 rounded-2xl border border-copper/30 bg-copper/10 px-5 py-4 text-sm text-[#6d4128]">
          <p className="font-bold">Comece criando um plano do clube.</p>
          <p className="mt-0.5 text-[13px]">
            Ex.: “Clube Corte Todo Mês” com 4 créditos por mês, ou “Clube Ilimitado” com todos os serviços incluídos. Depois adicione
            seus clientes como assinantes.
          </p>
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
        {/* Novo assinante */}
        <SectionCard
          title="Novo assinante"
          description="Vincule um cliente já cadastrado a um plano ativo. A vigência começa hoje pelo tempo do ciclo do plano."
        >
          {clients.length === 0 || activePlans.length === 0 ? (
            <p className="rounded-xl border border-dashed border-ink/15 bg-mist/50 px-4 py-3 text-sm text-ink/55">
              {clients.length === 0 ? (
                <>Cadastre um cliente em <Link href="/painel/clientes" className="link">Clientes</Link> antes de criar uma assinatura.</>
              ) : (
                <>Crie e ative um plano do clube abaixo para adicionar assinantes.</>
              )}
            </p>
          ) : (
            <form action={createSubscriberAction} className="space-y-4" data-testid="subscriber-create-form">
              <div>
                <label htmlFor="sub-client" className="label">Cliente *</label>
                <select id="sub-client" name="client_id" className="input" required defaultValue="">
                  <option value="" disabled>Selecione o cliente…</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}{c.phone ? ` · ${c.phone}` : c.email ? ` · ${c.email}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="sub-plan" className="label">Plano *</label>
                <select id="sub-plan" name="club_plan_id" className="input" required defaultValue="">
                  <option value="" disabled>Selecione o plano…</option>
                  {activePlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {formatBRL(p.price_cents)} / {p.cycle_months === 1 ? 'mês' : `${p.cycle_months} meses`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="sub-notes" className="label">Observação do pagamento</label>
                <input id="sub-notes" name="notes" className="input" maxLength={300} placeholder="Ex.: pago em dinheiro" />
              </div>
              <label className="flex items-start gap-2 text-sm text-ink/70">
                <input type="checkbox" name="paid" defaultChecked className="mt-0.5 h-4 w-4 accent-[var(--color-plum)]" />
                <span>
                  Primeira mensalidade paga agora
                  <span className="block text-xs text-ink/45">Registra o pagamento e lança a receita no financeiro.</span>
                </span>
              </label>
              <SubmitButton pendingLabel="Adicionando…" data-testid="subscriber-create-submit">
                <UserPlus size={16} aria-hidden="true" /> Adicionar assinante
              </SubmitButton>
            </form>
          )}
          <p className="mt-4 rounded-xl bg-mist px-4 py-3 text-xs leading-relaxed text-ink/55">
            <strong>Como funciona:</strong> o assinante ativo tem o benefício aplicado automaticamente ao agendar um serviço coberto
            pelo plano (ilimitado ou descontando créditos). Atendimentos cobertos pelo clube não geram receita de serviço no
            financeiro; a receita do clube vem das mensalidades.
          </p>
        </SectionCard>

        {/* Assinantes */}
        <section className="space-y-3">
          <h2 className="text-[15px] font-bold text-ink">
            Assinantes <span className="font-normal text-ink/45">({subs.length})</span>
          </h2>
          {subs.length === 0 ? (
            <EmptyState
              title="Nenhum assinante ainda"
              description="Adicione clientes ao clube para gerar receita recorrente e fidelizar sua base."
            />
          ) : (
            <ul className="space-y-3" data-testid="subscribers-list">
              {subs.map((s) => {
                const plan = s.club_plans;
                const isOpen = s.status !== 'canceled';
                const expired = s.status !== 'canceled' && s.current_period_end < today;
                return (
                  <li key={s.id} className={cn('card p-4', s.status === 'canceled' && 'opacity-65')} data-testid={`subscriber-item-${s.id}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold/20 text-[#8a6516]">
                          <Crown size={18} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-extrabold text-ink">
                              {s.clients ? (
                                <Link href={`/painel/clientes/${s.clients.id}`} className="hover:underline">{s.clients.name}</Link>
                              ) : (
                                'Cliente removido'
                              )}
                            </h3>
                            <Badge tone={s.status === 'active' ? 'sage' : s.status === 'overdue' ? 'amber' : 'neutral'}>
                              {s.status === 'active' ? 'Ativa' : s.status === 'overdue' ? 'Em atraso' : 'Cancelada'}
                            </Badge>
                            {expired && <Badge tone="red">Ciclo vencido</Badge>}
                          </div>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-ink/55">
                            <span className="font-bold text-ink/70">{plan?.name ?? 'Plano removido'}</span>
                            <span>{formatBRL(s.price_cents)}</span>
                            <span className="inline-flex items-center gap-1">
                              {plan?.benefit_type === 'unlimited' ? (
                                <><InfinityIcon size={12} aria-hidden="true" /> ilimitado</>
                              ) : (
                                <><Ticket size={12} aria-hidden="true" /> {s.credits_remaining ?? 0} crédito(s) restante(s)</>
                              )}
                            </span>
                          </p>
                          <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-ink/45">
                            <CalendarClock size={12} aria-hidden="true" />
                            {formatDateKey(s.current_period_start)} até {formatDateKey(s.current_period_end)}
                          </p>
                        </div>
                      </div>
                      {isOpen && (
                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          <form action={renewSubscriptionAction}>
                            <input type="hidden" name="id" value={s.id} />
                            <SubmitButton
                              pendingLabel="Renovando…"
                              size="sm"
                              confirm={`Registrar o pagamento e renovar a assinatura de ${s.clients?.name ?? 'cliente'} por mais ${plan?.cycle_months ?? 1} ${plan?.cycle_months === 1 ? 'mês' : 'meses'}?`}
                              data-testid={`subscriber-renew-${s.id}`}
                            >
                              <RefreshCw size={13} aria-hidden="true" /> Renovar
                            </SubmitButton>
                          </form>
                          <form action={cancelSubscriptionAction}>
                            <input type="hidden" name="id" value={s.id} />
                            <SubmitButton
                              pendingLabel="…"
                              variant="ghost"
                              size="sm"
                              className="text-red-700"
                              confirm={`Cancelar a assinatura de ${s.clients?.name ?? 'cliente'}? O histórico de pagamentos é preservado.`}
                              data-testid={`subscriber-cancel-${s.id}`}
                            >
                              <XCircle size={14} aria-hidden="true" /> Cancelar
                            </SubmitButton>
                          </form>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {canceledSubs.length > 0 && (
            <p className="text-xs text-ink/45">
              {canceledSubs.length} assinatura(s) cancelada(s) ficam listadas para histórico. Elas não ocupam o benefício do clube.
            </p>
          )}
        </section>
      </div>

      {/* Planos do clube */}
      <div className="mt-6 grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
        <SectionCard title="Novo plano do clube" description="Defina preço, ciclo e o benefício. Você pode cobrir todos os serviços ou escolher apenas alguns.">
          <form action={createClubPlanAction} className="space-y-4" data-testid="club-plan-create-form">
            <div>
              <label htmlFor="cp-name" className="label">Nome do plano *</label>
              <input id="cp-name" name="name" className="input" required minLength={2} maxLength={100} placeholder="Ex.: Clube Corte Mensal" />
            </div>
            <div>
              <label htmlFor="cp-desc" className="label">Descrição</label>
              <textarea id="cp-desc" name="description" rows={2} className="input resize-none" maxLength={500} placeholder="O que está incluso, regras e vantagens." />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="cp-price" className="label">Mensalidade do ciclo (R$) *</label>
                <input id="cp-price" name="price" inputMode="decimal" className="input" required defaultValue="0,00" placeholder="0,00" />
              </div>
              <div>
                <label htmlFor="cp-cycle" className="label">Ciclo (meses) *</label>
                <select id="cp-cycle" name="cycle_months" className="input" defaultValue={1}>
                  {[1, 2, 3, 4, 6, 12].map((m) => (
                    <option key={m} value={m}>{m === 1 ? 'Mensal (1 mês)' : `${m} meses`}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="cp-benefit" className="label">Benefício *</label>
                <select id="cp-benefit" name="benefit_type" className="input" defaultValue="unlimited">
                  <option value="unlimited">Ilimitado (serviços cobertos)</option>
                  <option value="credits">Por créditos (quantidade fixa por ciclo)</option>
                </select>
              </div>
              <div>
                <label htmlFor="cp-credits" className="label">Créditos por ciclo</label>
                <input id="cp-credits" name="credits_per_cycle" type="number" min={1} max={999} className="input" placeholder="Ex.: 4 (só p/ créditos)" />
              </div>
            </div>
            <fieldset>
              <legend className="label">Serviços cobertos</legend>
              {services.length === 0 ? (
                <p className="text-xs text-ink/50">Nenhum serviço cadastrado. Sem seleção, o plano cobre todos os serviços existentes.</p>
              ) : (
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {services.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 rounded-lg border border-ink/8 px-3 py-2 text-xs font-semibold text-ink/75">
                      <input type="checkbox" name="service_ids" value={s.id} className="h-3.5 w-3.5 accent-[var(--color-plum)]" />
                      {s.name}{!s.active ? ' (inativo)' : ''}
                    </label>
                  ))}
                </div>
              )}
              <p className="hint">Deixe todos desmarcados para cobrir todos os serviços do estabelecimento.</p>
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="cp-order" className="label">Ordem</label>
                <input id="cp-order" name="sort_order" type="number" min={0} max={999} defaultValue={plans.length + 1} className="input" />
              </div>
              <label className="flex items-end gap-2 pb-2.5 text-sm font-semibold text-ink/70">
                <input type="checkbox" name="active" defaultChecked className="h-4 w-4 accent-[var(--color-plum)]" />
                Plano ativo
              </label>
            </div>
            <SubmitButton pendingLabel="Criando…" data-testid="club-plan-create-submit">
              <Plus size={16} aria-hidden="true" /> Criar plano
            </SubmitButton>
          </form>
        </SectionCard>

        <section className="space-y-3">
          <h2 className="text-[15px] font-bold text-ink">
            Planos do clube <span className="font-normal text-ink/45">({plans.length})</span>
          </h2>
          {plans.length === 0 ? (
            <EmptyState title="Nenhum plano criado" description="Crie o primeiro plano ao lado para começar a vender assinaturas." />
          ) : (
            <ul className="space-y-3" data-testid="club-plans-list">
              {plans.map((p) => {
                const covered = planServices.get(p.id) ?? new Set<string>();
                const coveredNames = Array.from(covered).map((id) => servicesById.get(id)?.name ?? 'Serviço').slice(0, 4);
                return (
                  <li key={p.id} className={cn('card overflow-hidden', !p.active && 'opacity-70')} data-testid={`club-plan-item-${p.id}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-extrabold text-ink">{p.name}</h3>
                          {p.active ? <Badge tone="sage">Ativo</Badge> : <Badge tone="neutral">Inativo</Badge>}
                          {p.benefit_type === 'unlimited' ? (
                            <Badge tone="gold"><InfinityIcon size={11} aria-hidden="true" /> Ilimitado</Badge>
                          ) : (
                            <Badge tone="plum"><Ticket size={11} aria-hidden="true" /> {p.credits_per_cycle} crédito(s)/ciclo</Badge>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-ink/55">
                          <strong className="text-ink/75">{formatBRL(p.price_cents)}</strong> a cada {p.cycle_months === 1 ? 'mês' : `${p.cycle_months} meses`} ·{' '}
                          {covered.size === 0 ? 'todos os serviços' : coveredNames.join(', ') + (covered.size > 4 ? ` +${covered.size - 4}` : '')}
                        </p>
                        {p.description && <p className="mt-1.5 text-[13px] leading-relaxed text-ink/55">{p.description}</p>}
                      </div>
                      <form action={deleteClubPlanAction}>
                        <input type="hidden" name="id" value={p.id} />
                        <SubmitButton
                          pendingLabel="…"
                          variant="ghost"
                          size="sm"
                          className="px-2 text-red-700"
                          confirm={`Excluir o plano "${p.name}"? Planos com assinantes vinculados não podem ser excluídos — desative-o.`}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </SubmitButton>
                      </form>
                    </div>
                    <details className="group border-t border-ink/6">
                      <summary className="flex list-none items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-ink/55 transition hover:bg-mist/60 hover:text-ink">
                        <Pencil size={13} aria-hidden="true" /> Editar plano
                      </summary>
                      <form action={updateClubPlanAction} className="grid gap-3 border-t border-ink/6 bg-mist/40 p-4 sm:grid-cols-2">
                        <input type="hidden" name="id" value={p.id} />
                        <div className="sm:col-span-2">
                          <label className="label" htmlFor={`pl-name-${p.id}`}>Nome *</label>
                          <input id={`pl-name-${p.id}`} name="name" className="input" defaultValue={p.name} required minLength={2} maxLength={100} />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="label" htmlFor={`pl-desc-${p.id}`}>Descrição</label>
                          <textarea id={`pl-desc-${p.id}`} name="description" rows={2} className="input resize-none" defaultValue={p.description} maxLength={500} />
                        </div>
                        <div>
                          <label className="label" htmlFor={`pl-price-${p.id}`}>Valor do ciclo (R$) *</label>
                          <input id={`pl-price-${p.id}`} name="price" inputMode="decimal" className="input" defaultValue={centsToInput(p.price_cents)} required />
                        </div>
                        <div>
                          <label className="label" htmlFor={`pl-cycle-${p.id}`}>Ciclo (meses) *</label>
                          <select id={`pl-cycle-${p.id}`} name="cycle_months" className="input" defaultValue={p.cycle_months}>
                            {[1, 2, 3, 4, 6, 12].map((m) => (
                              <option key={m} value={m}>{m === 1 ? 'Mensal (1 mês)' : `${m} meses`}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="label" htmlFor={`pl-benefit-${p.id}`}>Benefício *</label>
                          <select id={`pl-benefit-${p.id}`} name="benefit_type" className="input" defaultValue={p.benefit_type}>
                            <option value="unlimited">Ilimitado</option>
                            <option value="credits">Por créditos</option>
                          </select>
                        </div>
                        <div>
                          <label className="label" htmlFor={`pl-credits-${p.id}`}>Créditos por ciclo</label>
                          <input id={`pl-credits-${p.id}`} name="credits_per_cycle" type="number" min={1} max={999} className="input" defaultValue={p.credits_per_cycle ?? ''} placeholder="Só p/ créditos" />
                        </div>
                        <div>
                          <label className="label" htmlFor={`pl-order-${p.id}`}>Ordem</label>
                          <input id={`pl-order-${p.id}`} name="sort_order" type="number" min={0} max={999} className="input" defaultValue={p.sort_order} />
                        </div>
                        <label className="flex items-end gap-2 pb-2.5 text-sm font-semibold text-ink/70">
                          <input type="checkbox" name="active" defaultChecked={p.active} className="h-4 w-4 accent-[var(--color-plum)]" />
                          Plano ativo
                        </label>
                        <fieldset className="sm:col-span-2">
                          <legend className="label">Serviços cobertos (nenhum marcado = todos)</legend>
                          {services.length === 0 ? (
                            <p className="text-xs text-ink/50">Nenhum serviço cadastrado.</p>
                          ) : (
                            <div className="grid gap-1.5 sm:grid-cols-2">
                              {services.map((s) => (
                                <label key={s.id} className="flex items-center gap-2 rounded-lg border border-ink/8 bg-white px-3 py-2 text-xs font-semibold text-ink/75">
                                  <input type="checkbox" name="service_ids" value={s.id} defaultChecked={covered.has(s.id)} className="h-3.5 w-3.5 accent-[var(--color-plum)]" />
                                  {s.name}{!s.active ? ' (inativo)' : ''}
                                </label>
                              ))}
                            </div>
                          )}
                        </fieldset>
                        <div className="sm:col-span-2">
                          <SubmitButton pendingLabel="Salvando…" size="sm">
                            <CheckCircle2 size={14} aria-hidden="true" /> Salvar plano
                          </SubmitButton>
                        </div>
                      </form>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <SectionCard
        title="Histórico de mensalidades recebidas"
        description="Últimos 40 pagamentos registrados no clube (novos assinantes e renovações)."
        className="mt-6"
      >
        {payments.length === 0 ? (
          <p className="rounded-xl border border-dashed border-ink/15 bg-mist/50 px-4 py-4 text-sm text-ink/55">
            Nenhuma mensalidade registrada ainda.
          </p>
        ) : (
          <ul className="space-y-1.5" data-testid="club-payments-list">
            {payments
              .filter((p) => subById.has(p.club_subscription_id) || activeSubIds.has(p.club_subscription_id))
              .map((p) => {
                const sub = subById.get(p.club_subscription_id);
                return (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/8 px-3.5 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-ink">
                        {sub?.clients?.name ?? 'Cliente'} <span className="font-semibold text-ink/50">· {sub?.club_plans?.name ?? 'Plano'}</span>
                      </p>
                      <p className="text-xs text-ink/50">
                        Ciclo {formatDateKey(p.period_start)} a {formatDateKey(p.period_end)}{p.notes ? ` · ${p.notes}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-extrabold text-sage">{formatBRL(p.amount_cents)}</span>
                  </li>
                );
              })}
          </ul>
        )}
        <p className="mt-4 text-xs leading-relaxed text-ink/45">
          As mensalidades pagas são lançadas no <Link href="/painel/financeiro" className="link">Financeiro</Link> como receita de origem
          “Clube”. Atendimentos cobertos pelo plano não geram nova receita ao serem concluídos.
        </p>
      </SectionCard>
    </div>
  );
}
