'use server';

import { revalidatePath } from 'next/cache';
import { runFormAction } from '@/lib/actions';
import { STOCK_UNITS } from '@/lib/constants';
import { AppError } from '@/lib/errors';
import { requireOwnerAction } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { isUuid, parseBRLToCents, parseNumberSafe } from '@/lib/validation';

const BASE = '/painel/estoque';

function revalidateStock() {
  revalidatePath(BASE);
  revalidatePath('/painel');
}

function parseProduct(formData: FormData) {
  const name = String(formData.get('name') ?? '').trim();
  const category = String(formData.get('category') ?? '').trim() || 'Geral';
  const skuRaw = String(formData.get('sku') ?? '').trim();
  const unit = String(formData.get('unit') ?? 'un').trim();
  const cost = parseBRLToCents(formData.get('cost'));
  const saleRaw = String(formData.get('sale_price') ?? '').trim();
  const sale = saleRaw ? parseBRLToCents(saleRaw) : null;
  const minStock = parseNumberSafe(formData.get('min_stock'), 0);
  const active = formData.get('active') === 'on' || formData.get('active') === 'true';

  if (name.length < 2 || name.length > 120) throw new AppError('NOME_INVALIDO');
  if (category.length > 60) throw new AppError('DADOS_INVALIDOS');
  if (!(STOCK_UNITS as readonly string[]).includes(unit)) throw new AppError('DADOS_INVALIDOS');
  if (cost === null || cost < 0) throw new AppError('VALOR_INVALIDO');
  if (saleRaw && (sale === null || sale < 0)) throw new AppError('VALOR_INVALIDO');
  if (!Number.isFinite(minStock) || minStock < 0 || minStock > 999_999) throw new AppError('QUANTIDADE_INVALIDA');

  return {
    name,
    category: category.slice(0, 60),
    sku: skuRaw ? skuRaw.slice(0, 60) : null,
    unit,
    cost_cents: cost,
    sale_price_cents: sale,
    min_stock: minStock,
    active,
  };
}

export async function createProductAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId, userId } = await requireOwnerAction({ feature: 'inventory' });
    const data = parseProduct(formData);
    const initialStock = parseNumberSafe(formData.get('initial_stock'), 0);
    if (!Number.isFinite(initialStock) || initialStock < 0 || initialStock > 999_999) throw new AppError('QUANTIDADE_INVALIDA');

    const supabase = await createClient();
    const { data: created, error } = await supabase
      .from('inventory_products')
      .insert({ establishment_id: estId, ...data })
      .select('id')
      .single();
    if (error) throw error;
    if (initialStock > 0 && created?.id) {
      const { error: movError } = await supabase.from('inventory_movements').insert({
        establishment_id: estId,
        product_id: created.id,
        type: 'in',
        quantity: initialStock,
        reason: 'Estoque inicial',
        unit_cost_cents: data.cost_cents,
        created_by: userId,
      });
      if (movError) throw movError;
    }
    revalidateStock();
    return 'produto-criado';
  });
}

export async function updateProductAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction({ feature: 'inventory' });
    const id = String(formData.get('id') ?? '');
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const data = parseProduct(formData);
    const supabase = await createClient();
    const { error } = await supabase
      .from('inventory_products')
      .update(data)
      .eq('id', id)
      .eq('establishment_id', estId);
    if (error) throw error;
    revalidateStock();
    return 'produto-atualizado';
  });
}

export async function deleteProductAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction({ feature: 'inventory' });
    const id = String(formData.get('id') ?? '');
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { error } = await supabase.from('inventory_products').delete().eq('id', id).eq('establishment_id', estId);
    if (error) throw error;
    revalidateStock();
    return 'produto-removido';
  });
}

export async function addMovementAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId, userId } = await requireOwnerAction({ feature: 'inventory' });
    const productId = String(formData.get('product_id') ?? '');
    const type = String(formData.get('type') ?? '');
    const quantityRaw = parseNumberSafe(formData.get('quantity'), 0);
    const reason = String(formData.get('reason') ?? '').trim().slice(0, 200);
    const unitCostRaw = String(formData.get('unit_cost') ?? '').trim();
    const unitCost = unitCostRaw ? parseBRLToCents(unitCostRaw) : null;

    if (!isUuid(productId)) throw new AppError('PRODUTO_INVALIDO');
    if (!['in', 'out', 'adjustment'].includes(type)) throw new AppError('DADOS_INVALIDOS');
    if (!Number.isFinite(quantityRaw) || quantityRaw === 0) throw new AppError('QUANTIDADE_INVALIDA');
    if (type !== 'adjustment' && quantityRaw < 0) throw new AppError('QUANTIDADE_INVALIDA');
    if (Math.abs(quantityRaw) > 999_999) throw new AppError('QUANTIDADE_INVALIDA');
    if (unitCostRaw && (unitCost === null || unitCost < 0)) throw new AppError('VALOR_INVALIDO');

    const supabase = await createClient();
    const { data: product } = await supabase
      .from('inventory_products')
      .select('id')
      .eq('id', productId)
      .eq('establishment_id', estId)
      .maybeSingle();
    if (!product) throw new AppError('PRODUTO_INVALIDO');

    const { error } = await supabase.from('inventory_movements').insert({
      establishment_id: estId,
      product_id: productId,
      type,
      quantity: quantityRaw,
      reason,
      unit_cost_cents: type === 'in' ? unitCost : null,
      created_by: userId,
    });
    if (error) throw error;
    revalidateStock();
    return 'movimentacao-registrada';
  });
}
