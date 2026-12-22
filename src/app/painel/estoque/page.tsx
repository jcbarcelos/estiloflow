import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  Package,
  PackagePlus,
  Plus,
  Settings2,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { SubmitButton } from '@/components/SubmitButton';
import { Badge, EmptyState, Notice, PageHeader, SectionCard, Stat, cn } from '@/components/ui';
import { STOCK_UNITS } from '@/lib/constants';
import { noticeParams } from '@/lib/errors';
import { formatDateTime } from '@/lib/datetime';
import { centsToInput, formatBRL, formatStock } from '@/lib/format';
import { requireOwnerPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { addMovementAction, createProductAction, deleteProductAction, updateProductAction } from './actions';

export const metadata = { title: 'Estoque' };

interface ProductRow {
  id: string;
  name: string;
  category: string;
  sku: string | null;
  unit: string;
  cost_cents: number;
  sale_price_cents: number | null;
  stock_quantity: number | string;
  min_stock: number | string;
  active: boolean;
}

interface MovementRow {
  id: string;
  product_id: string;
  type: 'in' | 'out' | 'adjustment';
  quantity: number | string;
  reason: string;
  unit_cost_cents: number | null;
  created_at: string;
}

const MOVEMENT_LABEL: Record<string, { label: string; tone: 'sage' | 'red' | 'amber' }> = {
  in: { label: 'Entrada', tone: 'sage' },
  out: { label: 'Saída', tone: 'red' },
  adjustment: { label: 'Ajuste', tone: 'amber' },
};

function stockState(p: ProductRow): 'out' | 'low' | 'ok' {
  const qty = Number(p.stock_quantity);
  const min = Number(p.min_stock);
  if (qty <= 0) return 'out';
  if (qty <= min) return 'low';
  return 'ok';
}

export default async function EstoquePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { estId } = await requireOwnerPage({ feature: 'inventory' });
  const sp = await searchParams;
  const { error, ok } = noticeParams(sp);
  const supabase = await createClient();

  const [{ data: estData }, { data: productsData }, { data: movementsData }] = await Promise.all([
    supabase.from('establishments').select('timezone').eq('id', estId).single(),
    supabase
      .from('inventory_products')
      .select('id,name,category,sku,unit,cost_cents,sale_price_cents,stock_quantity,min_stock,active')
      .eq('establishment_id', estId)
      .order('name'),
    supabase
      .from('inventory_movements')
      .select('id,product_id,type,quantity,reason,unit_cost_cents,created_at')
      .eq('establishment_id', estId)
      .order('created_at', { ascending: false })
      .limit(40),
  ]);

  const tz: string = (estData?.timezone as string | undefined) ?? 'America/Sao_Paulo';
  const products = (productsData ?? []) as unknown as ProductRow[];
  const movements = movementsData as unknown as MovementRow[] | null;
  const byId = new Map(products.map((p) => [p.id, p]));

  const activeProducts = products.filter((p) => p.active);
  const lowStock = activeProducts.filter((p) => stockState(p) === 'low');
  const outOfStock = activeProducts.filter((p) => stockState(p) === 'out');
  const stockValue = activeProducts.reduce((sum, p) => sum + Number(p.stock_quantity) * p.cost_cents, 0);

  return (
    <div data-testid="estoque-page">
      <PageHeader
        eyebrow="Estoque · Premium"
        title="Controle de estoque"
        subtitle="Cadastre produtos e acompanhe entradas, saídas e ajustes. O saldo é atualizado automaticamente a cada movimentação e nunca fica negativo."
      />

      <Notice error={error} ok={ok} className="mb-5" />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Produtos ativos" value={activeProducts.length} hint={`${products.length} cadastrado(s)`} tone="plum" />
        <Stat label="Estoque baixo" value={lowStock.length} hint={`No ou abaixo do mínimo (${lowStock.length})`} tone="copper" />
        <Stat label="Sem estoque" value={outOfStock.length} hint="Precisa de reposição" />
        <Stat label="Valor em estoque (custo)" value={formatBRL(stockValue)} hint="Soma de saldo × custo unitário" tone="sage" />
      </div>

      {(lowStock.length > 0 || outOfStock.length > 0) && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-bold">Atenção ao estoque</p>
            <p className="mt-0.5 text-[13px] leading-relaxed">
              {outOfStock.length > 0 && <><strong>Sem estoque:</strong> {outOfStock.map((p) => p.name).join(', ')}. </>}
              {lowStock.length > 0 && <><strong>Estoque baixo:</strong> {lowStock.map((p) => p.name).join(', ')}.</>}
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
        <div className="space-y-6">
          <SectionCard title="Novo produto" description="Cadastre o item e, se quiser, já registre o saldo inicial.">
            <form action={createProductAction} className="space-y-4" data-testid="product-create-form">
              <div>
                <label htmlFor="pr-name" className="label">Nome do produto *</label>
                <input id="pr-name" name="name" className="input" required minLength={2} maxLength={120} placeholder="Ex.: Pomada modeladora 120g" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="pr-cat" className="label">Categoria</label>
                  <input id="pr-cat" name="category" className="input" maxLength={60} placeholder="Ex.: Cabelo, Unhas…" />
                </div>
                <div>
                  <label htmlFor="pr-sku" className="label">SKU / código</label>
                  <input id="pr-sku" name="sku" className="input" maxLength={60} placeholder="Opcional" />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="pr-unit" className="label">Unidade *</label>
                  <select id="pr-unit" name="unit" className="input" defaultValue="un">
                    {STOCK_UNITS.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="pr-cost" className="label">Custo (R$) *</label>
                  <input id="pr-cost" name="cost" inputMode="decimal" className="input" defaultValue="0,00" required />
                </div>
                <div>
                  <label htmlFor="pr-sale" className="label">Venda (R$)</label>
                  <input id="pr-sale" name="sale_price" inputMode="decimal" className="input" placeholder="Opcional" />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="pr-init" className="label">Saldo inicial</label>
                  <input id="pr-init" name="initial_stock" type="number" step="0.001" min={0} className="input" defaultValue={0} />
                </div>
                <div>
                  <label htmlFor="pr-min" className="label">Estoque mínimo</label>
                  <input id="pr-min" name="min_stock" type="number" step="0.001" min={0} className="input" defaultValue={0} />
                  <p className="hint">Alerta quando o saldo ficar igual ou abaixo.</p>
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm font-semibold text-ink/70">
                <input type="checkbox" name="active" defaultChecked className="h-4 w-4 accent-[var(--color-plum)]" />
                Produto ativo
              </label>
              <SubmitButton pendingLabel="Cadastrando…" data-testid="product-create-submit">
                <PackagePlus size={16} aria-hidden="true" /> Cadastrar produto
              </SubmitButton>
            </form>
          </SectionCard>

          <SectionCard title="Registrar movimentação" description="Entradas somam ao saldo, saídas subtraem e ajustes definem a diferença (use valor negativo para reduzir).">
            {products.length === 0 ? (
              <p className="rounded-xl border border-dashed border-ink/15 bg-mist/50 px-4 py-3 text-sm text-ink/55">
                Cadastre um produto para começar a movimentar o estoque.
              </p>
            ) : (
              <form action={addMovementAction} className="space-y-4" data-testid="movement-form">
                <div>
                  <label htmlFor="mv-product" className="label">Produto *</label>
                  <select id="mv-product" name="product_id" className="input" required defaultValue="">
                    <option value="" disabled>Selecione…</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — saldo {formatStock(p.stock_quantity)} {p.unit}
                        {!p.active ? ' (inativo)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="mv-type" className="label">Tipo *</label>
                    <select id="mv-type" name="type" className="input" defaultValue="in" required>
                      <option value="in">Entrada (compra/reposição)</option>
                      <option value="out">Saída (uso/venda/perda)</option>
                      <option value="adjustment">Ajuste de inventário</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="mv-qty" className="label">Quantidade *</label>
                    <input id="mv-qty" name="quantity" type="number" step="0.001" className="input" required placeholder="Ex.: 5" />
                    <p className="hint">No ajuste, use número negativo para reduzir o saldo.</p>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="mv-reason" className="label">Motivo</label>
                    <input id="mv-reason" name="reason" className="input" maxLength={200} placeholder="Ex.: compra fornecedor, consumo interno" />
                  </div>
                  <div>
                    <label htmlFor="mv-cost" className="label">Custo unitário (entrada)</label>
                    <input id="mv-cost" name="unit_cost" inputMode="decimal" className="input" placeholder="Opcional" />
                  </div>
                </div>
                <SubmitButton pendingLabel="Registrando…" data-testid="movement-submit">
                  <Boxes size={16} aria-hidden="true" /> Registrar movimentação
                </SubmitButton>
              </form>
            )}
          </SectionCard>
        </div>

        <div className="space-y-6">
          <section className="space-y-3">
            <h2 className="text-[15px] font-bold text-ink">
              Produtos cadastrados <span className="font-normal text-ink/45">({products.length})</span>
            </h2>
            {products.length === 0 ? (
              <EmptyState
                title="Nenhum produto cadastrado"
                description="Cadastre pomadas, tintas, esmaltes, descartáveis e outros itens que você usa ou revende."
              />
            ) : (
              <ul className="space-y-3" data-testid="products-list">
                {products.map((p) => {
                  const state = stockState(p);
                  return (
                    <li key={p.id} className={cn('card overflow-hidden', !p.active && 'opacity-65')} data-testid={`product-item-${p.id}`}>
                      <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                        <div className="flex min-w-0 items-start gap-3">
                          <span
                            className={cn(
                              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                              state === 'ok' ? 'bg-plum/8 text-plum' : state === 'low' ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700',
                            )}
                          >
                            <Package size={17} aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-extrabold text-ink">{p.name}</h3>
                              <Badge tone="neutral">{p.category}</Badge>
                              {!p.active && <Badge tone="neutral">Inativo</Badge>}
                              {state === 'low' && <Badge tone="amber">Estoque baixo</Badge>}
                              {state === 'out' && <Badge tone="red">Sem estoque</Badge>}
                            </div>
                            <p className="mt-1 text-xs text-ink/55">
                              Saldo:{' '}
                              <strong className={state === 'ok' ? 'text-ink' : state === 'low' ? 'text-amber-700' : 'text-red-700'}>
                                {formatStock(p.stock_quantity)} {p.unit}
                              </strong>{' '}
                              · mínimo {formatStock(p.min_stock)} {p.unit}
                              {p.sku ? ` · SKU ${p.sku}` : ''}
                            </p>
                            <p className="mt-0.5 text-xs text-ink/45">
                              Custo {formatBRL(p.cost_cents)}
                              {p.sale_price_cents !== null ? ` · venda ${formatBRL(p.sale_price_cents)}` : ''}
                            </p>
                          </div>
                        </div>
                        <form action={deleteProductAction}>
                          <input type="hidden" name="id" value={p.id} />
                          <SubmitButton
                            pendingLabel="…"
                            variant="ghost"
                            size="sm"
                            className="px-2 text-red-700"
                            confirm={`Excluir o produto "${p.name}"? O histórico de movimentações dele também será removido.`}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </SubmitButton>
                        </form>
                      </div>

                      <details className="group border-t border-ink/6">
                        <summary className="flex list-none items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-ink/55 transition hover:bg-mist/60 hover:text-ink">
                          <Settings2 size={13} aria-hidden="true" /> Editar dados do produto
                        </summary>
                        <form action={updateProductAction} className="grid gap-3 border-t border-ink/6 bg-mist/40 p-4 sm:grid-cols-2">
                          <input type="hidden" name="id" value={p.id} />
                          <div className="sm:col-span-2">
                            <label className="label" htmlFor={`name-${p.id}`}>Nome *</label>
                            <input id={`name-${p.id}`} name="name" className="input" defaultValue={p.name} required minLength={2} maxLength={120} />
                          </div>
                          <div>
                            <label className="label" htmlFor={`cat-${p.id}`}>Categoria</label>
                            <input id={`cat-${p.id}`} name="category" className="input" defaultValue={p.category} maxLength={60} />
                          </div>
                          <div>
                            <label className="label" htmlFor={`sku-${p.id}`}>SKU</label>
                            <input id={`sku-${p.id}`} name="sku" className="input" defaultValue={p.sku ?? ''} maxLength={60} />
                          </div>
                          <div>
                            <label className="label" htmlFor={`unit-${p.id}`}>Unidade</label>
                            <select id={`unit-${p.id}`} name="unit" className="input" defaultValue={p.unit}>
                              {STOCK_UNITS.map((u) => (
                                <option key={u} value={u}>{u}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="label" htmlFor={`min-${p.id}`}>Estoque mínimo</label>
                            <input id={`min-${p.id}`} name="min_stock" type="number" step="0.001" min={0} className="input" defaultValue={Number(p.min_stock)} />
                          </div>
                          <div>
                            <label className="label" htmlFor={`cost-${p.id}`}>Custo (R$) *</label>
                            <input id={`cost-${p.id}`} name="cost" inputMode="decimal" className="input" defaultValue={centsToInput(p.cost_cents)} required />
                          </div>
                          <div>
                            <label className="label" htmlFor={`sale-${p.id}`}>Venda (R$)</label>
                            <input id={`sale-${p.id}`} name="sale_price" inputMode="decimal" className="input" defaultValue={p.sale_price_cents !== null ? centsToInput(p.sale_price_cents) : ''} placeholder="Opcional" />
                          </div>
                          <label className="flex items-center gap-2 text-sm font-semibold text-ink/70 sm:col-span-2">
                            <input type="checkbox" name="active" defaultChecked={p.active} className="h-4 w-4 accent-[var(--color-plum)]" />
                            Produto ativo
                          </label>
                          <div className="sm:col-span-2">
                            <SubmitButton pendingLabel="Salvando…" size="sm">
                              <SlidersHorizontal size={14} aria-hidden="true" /> Salvar produto
                            </SubmitButton>
                            <p className="hint mt-1">O saldo só muda por movimentações — use o formulário ao lado.</p>
                          </div>
                        </form>
                      </details>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <SectionCard title="Últimas movimentações" description="As 40 movimentações mais recentes, com data, tipo, produto e motivo.">
            {(movements ?? []).length === 0 ? (
              <p className="rounded-xl border border-dashed border-ink/15 bg-mist/50 px-4 py-4 text-sm text-ink/55">
                Nenhuma movimentação registrada ainda.
              </p>
            ) : (
              <ul className="space-y-1.5" data-testid="movements-list">
                {(movements ?? []).map((m) => {
                  const meta = MOVEMENT_LABEL[m.type];
                  const qty = Number(m.quantity);
                  return (
                    <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/8 px-3.5 py-2.5 text-sm">
                      <div className="flex min-w-0 items-start gap-2.5">
                        {m.type === 'in' ? (
                          <ArrowDownToLine size={15} className="mt-0.5 shrink-0 text-sage" aria-hidden="true" />
                        ) : m.type === 'out' ? (
                          <ArrowUpFromLine size={15} className="mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
                        ) : (
                          <Plus size={15} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-bold text-ink">{byId.get(m.product_id)?.name ?? 'Produto removido'}</p>
                          <p className="text-xs text-ink/50">
                            {formatDateTime(m.created_at, tz).replace(',', '')}
                            {m.reason ? ` · ${m.reason}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-xs font-extrabold tabular-nums text-ink/70">
                          {qty > 0 ? '+' : ''}{formatStock(qty)} {byId.get(m.product_id)?.unit ?? ''}
                        </span>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
