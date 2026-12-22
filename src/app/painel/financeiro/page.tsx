import Link from 'next/link';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Crown,
  Plus,
  Receipt,
  Scissors,
  Tag,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  Wrench,
} from 'lucide-react';
import { SubmitButton } from '@/components/SubmitButton';
import { Badge, EmptyState, Notice, PageHeader, SectionCard, Stat, cn } from '@/components/ui';
import { PAYMENT_METHOD_SUGGESTIONS } from '@/lib/constants';
import { noticeParams } from '@/lib/errors';
import {
  addMonthsKey,
  dayRangeUtc,
  formatDateKey,
  formatMonthLabel,
  monthRangeKeys,
  todayKey,
} from '@/lib/datetime';
import { formatBRL, formatPercent } from '@/lib/format';
import { requireOwnerPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { createCategoryAction, createEntryAction, deleteCategoryAction, deleteEntryAction } from './actions';

export const metadata = { title: 'Financeiro' };

interface EntryRow {
  id: string;
  type: 'income' | 'expense';
  category_id: string | null;
  description: string;
  amount_cents: number;
  occurred_on: string;
  payment_method: string | null;
  origin: 'service' | 'club' | 'manual';
  notes: string;
  created_at: string;
}

interface CategoryRow {
  id: string;
  name: string;
  kind: 'income' | 'expense';
}

const ORIGIN_META: Record<string, { label: string; tone: 'sage' | 'gold' | 'plum' }> = {
  service: { label: 'Atendimento', tone: 'sage' },
  club: { label: 'Clube', tone: 'gold' },
  manual: { label: 'Manual', tone: 'plum' },
};

function isMonthKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

function monthShortLabel(monthKey: string): string {
  const d = new Date(`${monthKey}-01T12:00:00Z`);
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'short' }).format(d).replace('.', '');
}

export default async function FinanceiroPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { estId, membership } = await requireOwnerPage({ feature: 'finance' });
  const sp = await searchParams;
  const { error, ok } = noticeParams(sp);
  const tz = membership.establishment.timezone;
  const today = todayKey(tz);
  const currentMonth = today.slice(0, 7);
  const selectedMonth = isMonthKey(sp.mes) ? sp.mes : currentMonth;
  const [selYear, selMon] = selectedMonth.split('-').map(Number);
  const { start: monthStart, end: monthEnd } = monthRangeKeys(selYear, selMon - 1);

  const chartMonths: string[] = [];
  for (let i = 5; i >= 0; i -= 1) chartMonths.push(addMonthsKey(`${selectedMonth}-01`, -i).slice(0, 7));
  const chartStart = `${chartMonths[0]}-01`;

  const supabase = await createClient();
  const [{ data: entriesData }, { data: categoriesData }, { count: completedCount }] = await Promise.all([
    supabase
      .from('finance_entries')
      .select('id,type,category_id,description,amount_cents,occurred_on,payment_method,origin,notes,created_at')
      .eq('establishment_id', estId)
      .gte('occurred_on', chartStart)
      .lte('occurred_on', monthEnd)
      .order('occurred_on', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(5000),
    supabase.from('finance_categories').select('id,name,kind').eq('establishment_id', estId).order('kind').order('name'),
    supabase
      .from('appointments')
      .select('id', { count: 'exact', head: true })
      .eq('establishment_id', estId)
      .eq('status', 'completed')
      .gte('starts_at', dayRangeUtc(monthStart, tz).startIso)
      .lt('starts_at', dayRangeUtc(monthEnd, tz).endIso),
  ]);

  const entries = (entriesData ?? []) as EntryRow[];
  const categories = (categoriesData ?? []) as CategoryRow[];
  const catById = new Map(categories.map((c) => [c.id, c]));
  const monthEntries = entries.filter((e) => e.occurred_on >= monthStart && e.occurred_on <= monthEnd);

  const income = monthEntries.filter((e) => e.type === 'income').reduce((s, e) => s + e.amount_cents, 0);
  const expense = monthEntries.filter((e) => e.type === 'expense').reduce((s, e) => s + e.amount_cents, 0);
  const profit = income - expense;
  const margin = income > 0 ? (profit / income) * 100 : 0;

  const serviceIncome = monthEntries
    .filter((e) => e.type === 'income' && e.origin === 'service')
    .reduce((s, e) => s + e.amount_cents, 0);
  const clubIncome = monthEntries
    .filter((e) => e.type === 'income' && e.origin === 'club')
    .reduce((s, e) => s + e.amount_cents, 0);
  const manualIncome = monthEntries
    .filter((e) => e.type === 'income' && e.origin === 'manual')
    .reduce((s, e) => s + e.amount_cents, 0);
  const serviceCount = monthEntries.filter((e) => e.type === 'income' && e.origin === 'service').length;
  const avgTicket = serviceCount > 0 ? Math.round(serviceIncome / serviceCount) : 0;

  const chart = chartMonths.map((m) => {
    const inc = entries.filter((e) => e.occurred_on.startsWith(m) && e.type === 'income').reduce((s, e) => s + e.amount_cents, 0);
    const exp = entries.filter((e) => e.occurred_on.startsWith(m) && e.type === 'expense').reduce((s, e) => s + e.amount_cents, 0);
    return { month: m, income: inc, expense: exp, profit: inc - exp };
  });
  const chartMax = Math.max(1, ...chart.flatMap((c) => [c.income, c.expense]));

  // Resumo por categoria no mês selecionado
  const incomeByCat = new Map<string, number>();
  const expenseByCat = new Map<string, number>();
  for (const e of monthEntries) {
    const key = e.category_id && catById.has(e.category_id) ? e.category_id : '__none';
    const map = e.type === 'income' ? incomeByCat : expenseByCat;
    map.set(key, (map.get(key) ?? 0) + e.amount_cents);
  }
  const sortedIncomeCats = Array.from(incomeByCat.entries()).sort((a, b) => b[1] - a[1]);
  const sortedExpenseCats = Array.from(expenseByCat.entries()).sort((a, b) => b[1] - a[1]);

  const incomeCats = categories.filter((c) => c.kind === 'income');
  const expenseCats = categories.filter((c) => c.kind === 'expense');
  const prevMonth = addMonthsKey(`${selectedMonth}-01`, -1).slice(0, 7);
  const nextMonth = addMonthsKey(`${selectedMonth}-01`, 1).slice(0, 7);
  const defaultDate = selectedMonth === currentMonth ? today : `${selectedMonth}-01`;
  const entriesForCategory = new Map<string, number>();
  for (const e of entries) {
    if (e.category_id) entriesForCategory.set(e.category_id, (entriesForCategory.get(e.category_id) ?? 0) + 1);
  }

  return (
    <div data-testid="financeiro-page">
      <PageHeader
        eyebrow="Financeiro · Premium"
        title="Visão financeira"
        subtitle="Acompanhe receitas, despesas e lucro. Atendimentos concluídos e mensalidades do clube entram automaticamente; você também pode lançar receitas e despesas manuais."
        actions={
          <div className="flex items-center gap-1.5">
            <Link href={`/painel/financeiro?mes=${prevMonth}`} className="btn-ghost btn-sm px-2" aria-label="Mês anterior" data-testid="month-prev">
              <ChevronLeft size={16} aria-hidden="true" />
            </Link>
            <span className="min-w-[150px] text-center text-sm font-extrabold capitalize text-ink" data-testid="selected-month">
              {formatMonthLabel(monthStart)}
            </span>
            <Link href={`/painel/financeiro?mes=${nextMonth}`} className="btn-ghost btn-sm px-2" aria-label="Próximo mês" data-testid="month-next">
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
            {selectedMonth !== currentMonth && (
              <Link href="/painel/financeiro" className="btn-secondary btn-sm ml-1">Mês atual</Link>
            )}
          </div>
        }
      />

      <Notice error={error} ok={ok} className="mb-5" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Receitas do mês"
          value={formatBRL(income)}
          hint={`Serviços ${formatBRL(serviceIncome)} · Clube ${formatBRL(clubIncome)} · Manuais ${formatBRL(manualIncome)}`}
          tone="sage"
        />
        <Stat label="Despesas do mês" value={formatBRL(expense)} hint={`${monthEntries.filter((e) => e.type === 'expense').length} lançamento(s)`} tone="copper" />
        <Stat
          label="Lucro líquido"
          value={formatBRL(profit)}
          hint={`Margem de ${formatPercent(margin, 1)} sobre as receitas`}
          tone={profit >= 0 ? 'plum' : 'copper'}
        />
        <Stat
          label="Ticket médio"
          value={formatBRL(avgTicket)}
          hint={`${completedCount ?? 0} atendimento(s) concluído(s) no mês`}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        {/* Gráfico 6 meses */}
        <SectionCard
          title="Receitas e despesas nos últimos 6 meses"
          description={`Considerando o mês selecionado (${formatMonthLabel(monthStart)}) e os 5 anteriores.`}
        >
          <div className="mb-4 flex flex-wrap items-center gap-4 text-xs font-semibold text-ink/55">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-sage" /> Receitas
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-copper" /> Despesas
            </span>
          </div>
          <div className="flex h-[220px] items-end justify-between gap-2 sm:gap-4" role="img" aria-label="Gráfico de receitas e despesas dos últimos 6 meses" data-testid="finance-chart">
            {chart.map((c) => {
              const incH = c.income > 0 ? Math.max(3, Math.round((c.income / chartMax) * 180)) : 0;
              const expH = c.expense > 0 ? Math.max(3, Math.round((c.expense / chartMax) * 180)) : 0;
              const isSelected = c.month === selectedMonth;
              return (
                <Link
                  key={c.month}
                  href={`/painel/financeiro?mes=${c.month}`}
                  className={cn(
                    'group flex h-full flex-1 flex-col items-center justify-end gap-1.5 rounded-xl px-1 pb-1 transition hover:bg-mist/70',
                    isSelected && 'bg-mist/60',
                  )}
                  title={`${formatMonthLabel(`${c.month}-01`)}: receitas ${formatBRL(c.income)} · despesas ${formatBRL(c.expense)} · lucro ${formatBRL(c.profit)}`}
                >
                  <div className="flex h-[184px] w-full items-end justify-center gap-1 sm:gap-1.5">
                    <div className="w-[38%] max-w-[26px] rounded-t-md bg-sage transition-all group-hover:opacity-90" style={{ height: `${incH}px` }} />
                    <div className="w-[38%] max-w-[26px] rounded-t-md bg-copper transition-all group-hover:opacity-90" style={{ height: `${expH}px` }} />
                  </div>
                  <span className={cn('text-[11px] font-bold capitalize', isSelected ? 'text-plum' : 'text-ink/50')}>
                    {monthShortLabel(c.month)}
                  </span>
                </Link>
              );
            })}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-ink/6 pt-4 text-xs sm:grid-cols-3">
            {chart
              .slice(-3)
              .map((c) => (
                <div key={c.month} className="rounded-xl bg-mist/60 px-3 py-2">
                  <p className="font-bold capitalize text-ink/60">{formatMonthLabel(`${c.month}-01`)}</p>
                  <p className="mt-0.5 font-extrabold text-sage">{formatBRL(c.income)}</p>
                  <p className="text-ink/45">
                    <TrendingDown size={11} className="mr-1 inline text-copper" aria-hidden="true" />
                    {formatBRL(c.expense)} · lucro <strong className={c.profit >= 0 ? 'text-ink/70' : 'text-red-700'}>{formatBRL(c.profit)}</strong>
                  </p>
                </div>
              ))}
          </div>
        </SectionCard>

        {/* Por categoria */}
        <SectionCard title="Resumo por categoria" description={`Lançamentos de ${formatMonthLabel(monthStart)}.`}>
          {monthEntries.length === 0 ? (
            <EmptyState
              title="Sem lançamentos neste mês"
              description="Conclua atendimentos na agenda ou registre receitas e despesas manuais no formulário ao lado."
            />
          ) : (
            <div className="space-y-5">
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#335647]">
                  <TrendingUp size={13} aria-hidden="true" /> Receitas
                </p>
                {sortedIncomeCats.length === 0 ? (
                  <p className="text-xs text-ink/45">Nenhuma receita neste mês.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {sortedIncomeCats.map(([catId, value]) => (
                      <li key={catId} className="flex items-center justify-between gap-2 text-sm">
                        <span className="truncate text-ink/70">{catId === '__none' ? 'Sem categoria' : (catById.get(catId)?.name ?? 'Categoria')}</span>
                        <span className="shrink-0 font-bold tabular-nums text-sage">{formatBRL(value)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#8a5335]">
                  <TrendingDown size={13} aria-hidden="true" /> Despesas
                </p>
                {sortedExpenseCats.length === 0 ? (
                  <p className="text-xs text-ink/45">Nenhuma despesa neste mês.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {sortedExpenseCats.map(([catId, value]) => (
                      <li key={catId} className="flex items-center justify-between gap-2 text-sm">
                        <span className="truncate text-ink/70">{catId === '__none' ? 'Sem categoria' : (catById.get(catId)?.name ?? 'Categoria')}</span>
                        <span className="shrink-0 font-bold tabular-nums text-copper">{formatBRL(value)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <p className="rounded-xl bg-mist px-3.5 py-2.5 text-xs leading-relaxed text-ink/50">
                Receitas de <strong>atendimento</strong> são lançadas ao concluir um agendamento (exceto os cobertos pelo clube). Receitas do{' '}
                <strong>clube</strong> vêm das mensalidades. Atendimentos agendados ainda não são receita realizada.
              </p>
            </div>
          )}
        </SectionCard>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
        <div className="space-y-6">
          <SectionCard title="Novo lançamento manual" description="Use para despesas (produtos, aluguel, marketing…) ou receitas não ligadas a um atendimento.">
            <form action={createEntryAction} className="space-y-4" data-testid="entry-create-form">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="fe-type" className="label">Tipo *</label>
                  <select id="fe-type" name="type" className="input" defaultValue="expense" required>
                    <option value="expense">Despesa (saída)</option>
                    <option value="income">Receita (entrada)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="fe-date" className="label">Data *</label>
                  <input id="fe-date" name="occurred_on" type="date" className="input" defaultValue={defaultDate} required />
                </div>
              </div>
              <div>
                <label htmlFor="fe-desc" className="label">Descrição *</label>
                <input id="fe-desc" name="description" className="input" required minLength={2} maxLength={200} placeholder="Ex.: Compra de produtos de revenda" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="fe-amount" className="label">Valor (R$) *</label>
                  <input id="fe-amount" name="amount" inputMode="decimal" className="input" required placeholder="0,00" />
                </div>
                <div>
                  <label htmlFor="fe-payment" className="label">Forma de pagamento</label>
                  <input id="fe-payment" name="payment_method" list="payment-method-options" className="input" maxLength={40} placeholder="Ex.: Pix" />
                  <datalist id="payment-method-options">
                    {PAYMENT_METHOD_SUGGESTIONS.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>
              </div>
              <div>
                <label htmlFor="fe-cat" className="label">Categoria</label>
                <select id="fe-cat" name="category_id" className="input" defaultValue="">
                  <option value="">Sem categoria</option>
                  {incomeCats.length > 0 && (
                    <optgroup label="Receitas">
                      {incomeCats.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </optgroup>
                  )}
                  {expenseCats.length > 0 && (
                    <optgroup label="Despesas">
                      {expenseCats.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </optgroup>
                  )}
                </select>
                <p className="hint">A categoria precisa ser do mesmo tipo do lançamento (receita ou despesa).</p>
              </div>
              <div>
                <label htmlFor="fe-notes" className="label">Observações</label>
                <textarea id="fe-notes" name="notes" rows={2} className="input resize-none" maxLength={500} placeholder="Opcional" />
              </div>
              <SubmitButton pendingLabel="Registrando…" data-testid="entry-create-submit">
                <Plus size={16} aria-hidden="true" /> Registrar lançamento
              </SubmitButton>
            </form>
          </SectionCard>

          <SectionCard title="Categorias" description="Organize receitas e despesas por categoria para entender melhor o seu negócio.">
            <form action={createCategoryAction} className="mb-4 grid gap-2.5 rounded-2xl bg-mist/60 p-3.5 sm:grid-cols-[1fr_130px_auto] sm:items-end" data-testid="category-create-form">
              <div>
                <label htmlFor="fc-name" className="label">Nova categoria *</label>
                <input id="fc-name" name="name" className="input" required minLength={2} maxLength={60} placeholder="Ex.: Marketing" />
              </div>
              <div>
                <label htmlFor="fc-kind" className="label">Tipo *</label>
                <select id="fc-kind" name="kind" className="input" defaultValue="expense">
                  <option value="expense">Despesa</option>
                  <option value="income">Receita</option>
                </select>
              </div>
              <SubmitButton pendingLabel="Criando…" size="sm" variant="secondary" data-testid="category-create-submit">
                <Tag size={14} aria-hidden="true" /> Criar
              </SubmitButton>
            </form>

            {categories.length === 0 ? (
              <p className="text-sm text-ink/50">Nenhuma categoria cadastrada ainda. Você pode lançar sem categoria ou criar as primeiras ao lado.</p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {(['income', 'expense'] as const).map((kind) => {
                  const list = kind === 'income' ? incomeCats : expenseCats;
                  return (
                    <div key={kind}>
                      <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-ink/40">
                        {kind === 'income' ? 'Receitas' : 'Despesas'} ({list.length})
                      </p>
                      {list.length === 0 ? (
                        <p className="text-xs text-ink/45">Nenhuma.</p>
                      ) : (
                        <ul className="space-y-1.5">
                          {list.map((c) => (
                            <li key={c.id} className="flex items-center justify-between gap-2 rounded-lg border border-ink/8 bg-white px-2.5 py-1.5 text-xs">
                              <span className="truncate font-semibold text-ink/75">{c.name}</span>
                              <form action={deleteCategoryAction}>
                                <input type="hidden" name="id" value={c.id} />
                                <SubmitButton
                                  pendingLabel="…"
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 px-1.5 text-red-700"
                                  confirm={
                                    (entriesForCategory.get(c.id) ?? 0) > 0
                                      ? `A categoria "${c.name}" possui lançamentos e não pode ser excluída.`
                                      : `Excluir a categoria "${c.name}"?`
                                  }
                                  disabled={(entriesForCategory.get(c.id) ?? 0) > 0}
                                >
                                  <Trash2 size={12} aria-hidden="true" />
                                </SubmitButton>
                              </form>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>
        </div>

        {/* Lançamentos do mês */}
        <SectionCard
          title={`Lançamentos de ${formatMonthLabel(monthStart)}`}
          description="Receitas de atendimentos e do clube são geradas automaticamente e não podem ser excluídas aqui. Lançamentos manuais podem ser removidos."
        >
          {monthEntries.length === 0 ? (
            <EmptyState
              title="Nenhum lançamento neste mês"
              description="Conclua um atendimento na agenda ou registre um lançamento manual para começar a acompanhar seus números."
              action={
                <Link href="/painel/agenda" className="btn-secondary btn-sm">
                  <CalendarDays size={14} aria-hidden="true" /> Ir para a agenda
                </Link>
              }
            />
          ) : (
            <ul className="space-y-2" data-testid="entries-list">
              {monthEntries.map((e) => {
                const origin = ORIGIN_META[e.origin] ?? ORIGIN_META.manual;
                const cat = e.category_id ? catById.get(e.category_id) : null;
                return (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/8 px-3.5 py-2.5" data-testid={`entry-item-${e.id}`}>
                    <div className="flex min-w-0 items-start gap-2.5">
                      {e.type === 'income' ? (
                        <ArrowUpCircle size={17} className="mt-0.5 shrink-0 text-sage" aria-hidden="true" />
                      ) : (
                        <ArrowDownCircle size={17} className="mt-0.5 shrink-0 text-copper" aria-hidden="true" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">{e.description}</p>
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink/50">
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays size={11} aria-hidden="true" />
                            {formatDateKey(e.occurred_on, { day: '2-digit', month: '2-digit' })}
                          </span>
                          {cat && <span className="inline-flex items-center gap-1"><Tag size={11} aria-hidden="true" /> {cat.name}</span>}
                          {e.payment_method && <span>{e.payment_method}</span>}
                          {e.origin === 'service' && <Scissors size={11} aria-label="Origem: atendimento" />}
                          {e.origin === 'club' && <Crown size={11} aria-label="Origem: clube" />}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className={cn('text-sm font-extrabold tabular-nums', e.type === 'income' ? 'text-sage' : 'text-copper')}>
                        {e.type === 'income' ? '+' : '−'} {formatBRL(e.amount_cents)}
                      </span>
                      <Badge tone={origin.tone}>{origin.label}</Badge>
                      {e.origin === 'manual' ? (
                        <form action={deleteEntryAction}>
                          <input type="hidden" name="id" value={e.id} />
                          <input type="hidden" name="mes" value={selectedMonth} />
                          <SubmitButton
                            pendingLabel="…"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-1.5 text-red-700"
                            confirm={`Excluir o lançamento "${e.description}"?`}
                            data-testid={`entry-delete-${e.id}`}
                          >
                            <Trash2 size={13} aria-hidden="true" />
                          </SubmitButton>
                        </form>
                      ) : (
                        <span className="flex h-7 w-7 items-center justify-center text-ink/25" title="Lançamento automático — não pode ser excluído">
                          <Wrench size={13} aria-hidden="true" />
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-mist px-4 py-3 text-xs text-ink/55">
            <span className="inline-flex items-center gap-1.5">
              <Receipt size={14} className="text-plum" aria-hidden="true" />
              {monthEntries.length} lançamento(s) em {formatMonthLabel(monthStart)}
            </span>
            <span className="inline-flex items-center gap-1.5 font-bold text-ink/70">
              <Wallet size={14} className="text-plum" aria-hidden="true" /> Resultado: {formatBRL(profit)}
            </span>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
