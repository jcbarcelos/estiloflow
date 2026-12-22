import Link from 'next/link';
import {
  Building2,
  CalendarClock,
  CircleDollarSign,
  ExternalLink,
  FileText,
  Filter,
  Globe,
  Layers,
  Mail,
  Phone,
  RefreshCw,
  Search,
  Timer,
  TriangleAlert,
} from 'lucide-react';
import { AccessPhaseBadge } from '@/components/AppointmentBits';
import { SubmitButton } from '@/components/SubmitButton';
import { Badge, EmptyState, Notice, PageHeader, SectionCard, Stat, cn } from '@/components/ui';
import { formatDateKey, formatDateTime } from '@/lib/datetime';
import { noticeParams } from '@/lib/errors';
import { formatBRL } from '@/lib/format';
import { requirePlatformAdminPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import type { AccessState } from '@/lib/types';
import { refreshStatusesAction } from './actions';

export const metadata = { title: 'Admin · Estabelecimentos' };

interface SubRow {
  status: string;
  plan_id: string;
  trial_granted: boolean;
  trial_started_at: string | null;
  trial_ends_at: string | null;
  current_period_end: string | null;
  grace_days: number;
  canceled_at: string | null;
}

interface EstRow {
  id: string;
  name: string;
  slug: string;
  email: string;
  phone: string;
  document_type: string;
  is_published: boolean;
  created_at: string;
  plan_id: string;
  plans: { name: string; price_cents: number } | null;
  subscriptions: SubRow[] | SubRow | null;
}

interface InvoiceRow {
  id: string;
  establishment_id: string;
  description: string;
  amount_cents: number;
  status: 'pending' | 'paid' | 'overdue' | 'canceled';
  due_date: string;
  paid_at: string | null;
  created_at: string;
}

const PHASES = ['all', 'trialing', 'active', 'grace', 'blocked', 'canceled'] as const;
type PhaseFilter = (typeof PHASES)[number];

const PHASE_LABEL: Record<string, string> = {
  all: 'Todos os status',
  trialing: 'Em teste grátis',
  active: 'Ativos (em dia)',
  grace: 'Em tolerância',
  blocked: 'Bloqueados',
  canceled: 'Cancelados',
};

const INVOICE_STATUS: Record<string, { label: string; tone: 'amber' | 'sage' | 'red' | 'neutral' }> = {
  pending: { label: 'Pendente', tone: 'amber' },
  paid: { label: 'Paga', tone: 'sage' },
  overdue: { label: 'Vencida', tone: 'red' },
  canceled: { label: 'Cancelada', tone: 'neutral' },
};

function sanitizeSearch(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9À-ÿ\s@._-]/g, '').trim().slice(0, 60);
}

function subOf(est: EstRow): SubRow | null {
  if (Array.isArray(est.subscriptions)) return est.subscriptions[0] ?? null;
  return est.subscriptions ?? null;
}

function fmtDate(iso: string | null | undefined, tz = 'America/Sao_Paulo'): string {
  if (!iso) return '—';
  return formatDateKey(iso.slice(0, 10), { timeZone: tz, day: '2-digit', month: 'short', year: 'numeric' });
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePlatformAdminPage();
  const sp = await searchParams;
  const { error, ok } = noticeParams(sp);
  const q = typeof sp.q === 'string' ? sanitizeSearch(sp.q) : '';
  const fase: PhaseFilter = (PHASES as readonly string[]).includes(String(sp.fase)) ? (sp.fase as PhaseFilter) : 'all';

  const supabase = await createClient();
  let query = supabase
    .from('establishments')
    .select(
      'id,name,slug,email,phone,document_type,is_published,created_at,plan_id,plans(name,price_cents),subscriptions(status,plan_id,trial_granted,trial_started_at,trial_ends_at,current_period_end,grace_days,canceled_at)',
    )
    .order('created_at', { ascending: false })
    .limit(120);
  if (q) {
    const like = `%${q}%`;
    query = query.or(`name.ilike.${like},slug.ilike.${like},email.ilike.${like}`);
  }

  const [{ data: estData, error: queryError }, { data: invoicesData }] = await Promise.all([
    query,
    supabase
      .from('billing_invoices')
      .select('id,establishment_id,description,amount_cents,status,due_date,paid_at,created_at')
      .order('created_at', { ascending: false })
      .limit(400),
  ]);

  const allRows = (estData ?? []) as unknown as EstRow[];
  const stateEntries = await Promise.all(
    allRows.map(async (est) => {
      const { data } = await supabase.rpc('establishment_access_state', { p_establishment_id: est.id });
      const state = (data ?? { phase: 'blocked', allowed: false }) as AccessState;
      return [est.id, state] as const;
    }),
  );
  const stateById = new Map<string, AccessState>(stateEntries);

  const rows = allRows
    .map((est) => ({ est, sub: subOf(est), state: stateById.get(est.id) as AccessState }))
    .filter((r) => fase === 'all' || r.state.phase === fase);

  const invoices = (invoicesData ?? []) as InvoiceRow[];
  const invoicesByEst = new Map<string, InvoiceRow[]>();
  for (const inv of invoices) {
    const list = invoicesByEst.get(inv.establishment_id) ?? [];
    if (list.length < 6) list.push(inv);
    invoicesByEst.set(inv.establishment_id, list);
  }
  const pendingCountByEst = new Map<string, number>();
  for (const inv of invoices) {
    if (inv.status === 'pending') pendingCountByEst.set(inv.establishment_id, (pendingCountByEst.get(inv.establishment_id) ?? 0) + 1);
  }

  const total = rows.length;
  const published = rows.filter((r) => r.est.is_published).length;
  const trialing = rows.filter((r) => r.state.phase === 'trialing').length;
  const paying = rows.filter((r) => r.state.phase === 'active');
  const mrr = paying.reduce((sum, r) => sum + (r.state.price_cents ?? 0), 0);
  const atRisk = rows.filter((r) => r.state.phase === 'grace' || r.state.phase === 'blocked').length;

  return (
    <div data-testid="admin-page">
      <PageHeader
        eyebrow="Administração da plataforma"
        title="Estabelecimentos e assinaturas"
        subtitle="Visão geral de todos os estabelecimentos cadastrados, situação de cada assinatura (teste, ativa, tolerância ou bloqueada) e histórico de faturas. Dados acessados com autorização de administrador da plataforma e registrados por RLS."
        actions={
          <>
            <form action={refreshStatusesAction}>
              <SubmitButton pendingLabel="Atualizando…" variant="secondary" size="sm" data-testid="admin-refresh-statuses">
                <RefreshCw size={14} aria-hidden="true" /> Atualizar status
              </SubmitButton>
            </form>
            <Link href="/admin/planos" className="btn-primary btn-sm">
              <Layers size={14} aria-hidden="true" /> Planos e preços
            </Link>
          </>
        }
      />

      <Notice error={error ?? (queryError ? 'DADOS_INVALIDOS' : null)} ok={ok} className="mb-5" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Estabelecimentos" value={total} hint={`${published} com página publicada`} tone="plum" />
        <Stat label="Em teste grátis" value={trialing} hint="Dentro dos dias de teste gratuitos" />
        <Stat
          label="Ativos pagantes"
          value={paying.length}
          hint={`Receita recorrente mensal: ${formatBRL(mrr)}`}
          tone="sage"
        />
        <Stat
          label="Tolerância ou bloqueados"
          value={atRisk}
          hint={`${rows.filter((r) => r.state.phase === 'blocked').length} bloqueado(s) · ${rows.filter((r) => r.state.phase === 'grace').length} em tolerância`}
          tone="copper"
        />
      </div>

      <form method="get" className="card mt-6 flex flex-col gap-3 p-4 sm:flex-row sm:items-end" data-testid="admin-filter-form">
        <div className="min-w-0 flex-1">
          <label htmlFor="adm-q" className="label">Buscar estabelecimento</label>
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/35" aria-hidden="true" />
            <input
              id="adm-q"
              name="q"
              defaultValue={q}
              className="input pl-8"
              placeholder="Nome, link público ou e-mail"
            />
          </div>
        </div>
        <div className="w-full sm:w-[210px]">
          <label htmlFor="adm-fase" className="label">Situação da assinatura</label>
          <select id="adm-fase" name="fase" className="input" defaultValue={fase}>
            {PHASES.map((p) => (
              <option key={p} value={p}>{PHASE_LABEL[p]}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button type="submit" className="btn-primary btn-sm h-[42px]">
            <Filter size={14} aria-hidden="true" /> Filtrar
          </button>
          {(q || fase !== 'all') && (
            <Link href="/admin" className="btn-ghost btn-sm h-[42px]">Limpar</Link>
          )}
        </div>
      </form>

      <SectionCard
        title={`Resultados (${rows.length})`}
        description={
          q || fase !== 'all'
            ? 'Filtros aplicados. Os indicadores acima refletem os estabelecimentos listados.'
            : 'Os 120 estabelecimentos mais recentes. Use a busca para encontrar um cadastro específico.'
        }
        className="mt-6"
      >
        {rows.length === 0 ? (
          <EmptyState
            title={q || fase !== 'all' ? 'Nenhum estabelecimento encontrado com estes filtros' : 'Nenhum estabelecimento cadastrado ainda'}
            description={
              q || fase !== 'all'
                ? 'Tente outro termo de busca ou selecione “Todos os status”.'
                : 'Quando um barbeiro, salão ou manicure concluir o cadastro, o estabelecimento aparecerá aqui.'
            }
          />
        ) : (
          <ul className="space-y-3" data-testid="admin-establishments-list">
            {rows.map(({ est, sub, state }) => {
              const estInvoices = invoicesByEst.get(est.id) ?? [];
              const pending = pendingCountByEst.get(est.id) ?? 0;
              const planName = est.plans?.name ?? state.plan_name ?? 'Plano';
              const price = est.plans?.price_cents ?? state.price_cents ?? 0;
              return (
                <li key={est.id} className="rounded-2xl border border-ink/8 bg-white p-4" data-testid={`admin-est-${est.id}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className={cn(
                          'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl',
                          state.allowed ? 'bg-plum/8 text-plum' : 'bg-red-100 text-red-700',
                        )}
                      >
                        <Building2 size={19} aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-extrabold text-ink">{est.name}</h3>
                          <AccessPhaseBadge phase={state.phase} />
                          {est.is_published ? (
                            <Badge tone="sage"><Globe size={11} aria-hidden="true" /> Publicada</Badge>
                          ) : (
                            <Badge tone="neutral">Rascunho</Badge>
                          )}
                          {pending > 0 && <Badge tone="amber">{pending} fatura(s) pendente(s)</Badge>}
                          {!state.allowed && state.phase !== 'trialing' && (
                            <Badge tone="red"><TriangleAlert size={11} aria-hidden="true" /> Acesso pausado</Badge>
                          )}
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink/55">
                          <span className="inline-flex items-center gap-1">
                            <Layers size={12} aria-hidden="true" /> {planName} · {formatBRL(price)}/mês
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Mail size={12} aria-hidden="true" /> {est.email}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Phone size={12} aria-hidden="true" /> {est.phone}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <FileText size={12} aria-hidden="true" /> {est.document_type.toUpperCase()}
                          </span>
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink/45">
                          <span>Cadastro em {formatDateTime(est.created_at, 'America/Sao_Paulo').replace(',', '')}</span>
                          {state.phase === 'trialing' && (
                            <span className="inline-flex items-center gap-1 font-semibold text-plum">
                              <Timer size={11} aria-hidden="true" /> Teste até {fmtDate(state.trial_ends_at)}
                            </span>
                          )}
                          {state.phase === 'active' && state.current_period_end && (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#335647]">
                              <CalendarClock size={11} aria-hidden="true" /> Período até {fmtDate(state.current_period_end)}
                            </span>
                          )}
                          {state.phase === 'grace' && state.grace_until && (
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                              <Timer size={11} aria-hidden="true" /> Tolerância até {fmtDate(state.grace_until)}
                            </span>
                          )}
                          {state.phase === 'blocked' && (
                            <span className="font-semibold text-red-700">Acesso bloqueado após o fim da tolerância</span>
                          )}
                          {sub?.trial_granted === false && <span>Sem teste gratuito (já utilizado)</span>}
                          {sub && sub.grace_days !== undefined && <span>Tolerância configurada: {sub.grace_days} dia(s)</span>}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {est.is_published && (
                        <a href={`/e/${est.slug}`} target="_blank" rel="noreferrer" className="btn-secondary btn-sm">
                          Ver página <ExternalLink size={13} aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>

                  <details className="mt-3 rounded-xl bg-mist/50">
                    <summary className="cursor-pointer px-3.5 py-2 text-xs font-bold text-ink/55">
                      Faturas recentes ({estInvoices.length}) · slug /{est.slug}
                    </summary>
                    <div className="border-t border-ink/6 px-3.5 py-3">
                      {estInvoices.length === 0 ? (
                        <p className="text-xs text-ink/45">Nenhuma fatura emitida para este estabelecimento.</p>
                      ) : (
                        <ul className="space-y-1.5">
                          {estInvoices.map((inv) => {
                            const meta = INVOICE_STATUS[inv.status] ?? INVOICE_STATUS.canceled;
                            return (
                              <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs">
                                <span className="min-w-0 flex-1 truncate text-ink/70">
                                  <CircleDollarSign size={12} className="mr-1 inline text-plum" aria-hidden="true" />
                                  {inv.description} · venc. {formatDateKey(inv.due_date, { day: '2-digit', month: '2-digit', year: 'numeric' })}
                                  {inv.paid_at ? ` · paga em ${formatDateKey(inv.paid_at.slice(0, 10), { day: '2-digit', month: '2-digit', year: 'numeric' })}` : ''}
                                </span>
                                <span className="flex shrink-0 items-center gap-2">
                                  <strong className="tabular-nums text-ink/75">{formatBRL(inv.amount_cents)}</strong>
                                  <Badge tone={meta.tone}>{meta.label}</Badge>
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
        {rows.length > 0 && (
          <p className="mt-4 text-xs leading-relaxed text-ink/45">
            As ações de bloqueio, tolerância e cobrança são executadas pelo servidor (webhooks do Asaas e rotina
            <code className="mx-1 font-mono">/api/cron/billing</code>). O botão “Atualizar status” apenas recalcula os estados com base
            no relógio do servidor.
          </p>
        )}
      </SectionCard>
    </div>
  );
}
