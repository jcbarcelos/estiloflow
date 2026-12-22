'use server';

import { revalidatePath } from 'next/cache';
import { runFormAction } from '@/lib/actions';
import { AppError } from '@/lib/errors';
import { requireOwnerAction } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { isUuid, isValidDateKey, parseBRLToCents } from '@/lib/validation';

const BASE = '/painel/financeiro';

function revalidateFinance() {
  revalidatePath(BASE);
  revalidatePath('/painel');
}

function parseKind(value: unknown): 'income' | 'expense' {
  const kind = String(value ?? '');
  if (kind !== 'income' && kind !== 'expense') throw new AppError('DADOS_INVALIDOS');
  return kind;
}

export async function createCategoryAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction({ feature: 'finance' });
    const name = String(formData.get('name') ?? '').trim();
    const kind = parseKind(formData.get('kind'));
    if (name.length < 2 || name.length > 60) throw new AppError('NOME_INVALIDO');

    const supabase = await createClient();
    const { data: existing } = await supabase
      .from('finance_categories')
      .select('id')
      .eq('establishment_id', estId)
      .eq('kind', kind)
      .ilike('name', name)
      .maybeSingle();
    if (existing) throw new AppError('CATEGORIA_JA_EXISTE');

    const { error } = await supabase.from('finance_categories').insert({ establishment_id: estId, name, kind });
    if (error) {
      if (error.code === '23505') throw new AppError('CATEGORIA_JA_EXISTE');
      throw error;
    }
    revalidateFinance();
    return 'categoria-criada';
  });
}

export async function deleteCategoryAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction({ feature: 'finance' });
    const id = String(formData.get('id') ?? '');
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');

    const supabase = await createClient();
    const { count } = await supabase
      .from('finance_entries')
      .select('id', { count: 'exact', head: true })
      .eq('establishment_id', estId)
      .eq('category_id', id);
    if ((count ?? 0) > 0) throw new AppError('REGISTRO_EM_USO');

    const { data: removed, error } = await supabase
      .from('finance_categories')
      .delete()
      .eq('id', id)
      .eq('establishment_id', estId)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!removed) throw new AppError('NAO_ENCONTRADO');
    revalidateFinance();
    return 'categoria-removida';
  });
}

export async function createEntryAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId, userId } = await requireOwnerAction({ feature: 'finance' });
    const type = parseKind(formData.get('type'));
    const description = String(formData.get('description') ?? '').trim();
    const amount = parseBRLToCents(formData.get('amount'));
    const occurredOn = String(formData.get('occurred_on') ?? '').trim();
    const categoryIdRaw = String(formData.get('category_id') ?? '').trim();
    const paymentMethod = String(formData.get('payment_method') ?? '').trim();
    const notes = String(formData.get('notes') ?? '').trim();
    const month = occurredOn.slice(0, 7);

    if (description.length < 2 || description.length > 200) throw new AppError('DADOS_INVALIDOS');
    if (amount === null || amount <= 0 || amount > 99_999_999) throw new AppError('VALOR_INVALIDO');
    if (!isValidDateKey(occurredOn)) throw new AppError('DADOS_INVALIDOS');
    if (paymentMethod.length > 40 || notes.length > 500) throw new AppError('DADOS_INVALIDOS');
    if (categoryIdRaw && !isUuid(categoryIdRaw)) throw new AppError('DADOS_INVALIDOS');

    const supabase = await createClient();
    let categoryId: string | null = null;
    if (categoryIdRaw) {
      const { data: cat } = await supabase
        .from('finance_categories')
        .select('id,kind')
        .eq('id', categoryIdRaw)
        .eq('establishment_id', estId)
        .maybeSingle();
      if (!cat || cat.kind !== type) throw new AppError('DADOS_INVALIDOS');
      categoryId = cat.id as string;
    }

    const { error } = await supabase.from('finance_entries').insert({
      establishment_id: estId,
      type,
      category_id: categoryId,
      description,
      amount_cents: amount,
      occurred_on: occurredOn,
      payment_method: paymentMethod || null,
      origin: 'manual',
      notes,
      created_by: userId,
    });
    if (error) throw error;
    revalidateFinance();
    return { ok: 'lancamento-criado', path: `${BASE}?mes=${month}` };
  });
}

export async function deleteEntryAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction({ feature: 'finance' });
    const id = String(formData.get('id') ?? '');
    const monthRaw = String(formData.get('mes') ?? '');
    const month = /^\d{4}-\d{2}$/.test(monthRaw) ? monthRaw : null;
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');

    const supabase = await createClient();
    const { data: entry } = await supabase
      .from('finance_entries')
      .select('id,origin')
      .eq('id', id)
      .eq('establishment_id', estId)
      .maybeSingle();
    if (!entry) throw new AppError('NAO_ENCONTRADO');
    if (entry.origin !== 'manual') throw new AppError('OPERACAO_NAO_PERMITIDA');

    const { error } = await supabase.from('finance_entries').delete().eq('id', id).eq('establishment_id', estId);
    if (error) throw error;
    revalidateFinance();
    return { ok: 'lancamento-removido', path: month ? `${BASE}?mes=${month}` : BASE };
  });
}
