'use server';

import { revalidatePath } from 'next/cache';
import { runFormAction } from '@/lib/actions';
import { AppError } from '@/lib/errors';
import { requireOwnerAction } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { parseBRLToCents, parseIntSafe, isUuid } from '@/lib/validation';

const BASE = '/painel/servicos';

function revalidateAll() {
  revalidatePath('/painel/servicos');
  revalidatePath('/painel/equipe');
  revalidatePath('/painel/clube');
  revalidatePath('/painel');
}

function parseService(formData: FormData) {
  const name = String(formData.get('name') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim().slice(0, 500);
  const duration = parseIntSafe(formData.get('duration_minutes'), 0);
  const price = parseBRLToCents(formData.get('price'));
  const active = formData.get('active') === 'on' || formData.get('active') === 'true';
  if (name.length < 2 || name.length > 120) throw new AppError('DADOS_INVALIDOS');
  if (duration < 5 || duration > 600) throw new AppError('DADOS_INVALIDOS');
  if (price === null || price < 0 || price > 100_000_00) throw new AppError('VALOR_INVALIDO');
  return { name, description, duration_minutes: duration, price_cents: price, active };
}

export async function createServiceAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const data = parseService(formData);
    const order = parseIntSafe(formData.get('sort_order'), 0);
    const supabase = await createClient();
    const { error } = await supabase.from('services').insert({
      establishment_id: estId,
      ...data,
      sort_order: order,
    });
    if (error) throw error;
    revalidateAll();
    return 'servico-criado';
  });
}

export async function updateServiceAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const id = String(formData.get('id') ?? '');
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const data = parseService(formData);
    const order = parseIntSafe(formData.get('sort_order'), 0);
    const supabase = await createClient();
    const { error } = await supabase
      .from('services')
      .update({ ...data, sort_order: order })
      .eq('id', id)
      .eq('establishment_id', estId);
    if (error) throw error;
    revalidateAll();
    return 'servico-atualizado';
  });
}

export async function toggleServiceAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const id = String(formData.get('id') ?? '');
    const active = formData.get('active') === '1';
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { error } = await supabase.from('services').update({ active }).eq('id', id).eq('establishment_id', estId);
    if (error) throw error;
    revalidateAll();
    return 'servico-atualizado';
  });
}

export async function deleteServiceAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const id = String(formData.get('id') ?? '');
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { error } = await supabase.from('services').delete().eq('id', id).eq('establishment_id', estId);
    if (error) throw error;
    revalidateAll();
    return 'servico-removido';
  });
}
