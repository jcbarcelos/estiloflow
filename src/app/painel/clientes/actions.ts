'use server';

import { revalidatePath } from 'next/cache';
import { runFormAction } from '@/lib/actions';
import { AppError } from '@/lib/errors';
import { requireOwnerAction } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import {
  isUuid,
  isValidDateKey,
  isValidEmail,
  isValidPhone,
  normalizeEmail,
  normalizePhone,
} from '@/lib/validation';

const BASE = '/painel/clientes';

function revalidateClients(id?: string) {
  revalidatePath('/painel/clientes');
  revalidatePath('/painel/crm');
  revalidatePath('/painel/clube');
  revalidatePath('/painel');
  if (id) revalidatePath(`${BASE}/${id}`);
}

function parseClient(formData: FormData) {
  const name = String(formData.get('name') ?? '').trim();
  const rawPhone = String(formData.get('phone') ?? '').trim();
  const email = normalizeEmail(String(formData.get('email') ?? ''));
  const birthdateRaw = String(formData.get('birthdate') ?? '').trim();
  const notes = String(formData.get('notes') ?? '').trim().slice(0, 1000);
  const acceptsMarketing = formData.get('accepts_marketing') === 'on' || formData.get('accepts_marketing') === 'true';
  const tags = String(formData.get('tags') ?? '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 12)
    .map((t) => t.slice(0, 30));

  if (name.length < 2 || name.length > 120) throw new AppError('NOME_INVALIDO');
  if (rawPhone && !isValidPhone(rawPhone)) throw new AppError('TELEFONE_INVALIDO');
  if (email && !isValidEmail(email)) throw new AppError('EMAIL_INVALIDO');
  if (!rawPhone && !email) throw new AppError('CONTATO_OBRIGATORIO');
  if (birthdateRaw && !isValidDateKey(birthdateRaw)) throw new AppError('DATA_NASCIMENTO_INVALIDA');

  return {
    name,
    phone: rawPhone ? normalizePhone(rawPhone) : null,
    email: email || null,
    birthdate: birthdateRaw || null,
    notes,
    accepts_marketing: acceptsMarketing,
    tags,
  };
}

export async function createClientAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const data = parseClient(formData);
    const supabase = await createClient();
    const { data: created, error } = await supabase
      .from('clients')
      .insert({ establishment_id: estId, ...data })
      .select('id')
      .single();
    if (error) throw error;
    revalidateClients(created?.id as string | undefined);
    return 'cliente-criado';
  });
}

export async function updateClientAction(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const path = isUuid(id) ? `${BASE}/${id}` : BASE;
  await runFormAction(path, async () => {
    const { estId } = await requireOwnerAction();
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const data = parseClient(formData);
    const supabase = await createClient();
    const { error } = await supabase.from('clients').update(data).eq('id', id).eq('establishment_id', estId);
    if (error) throw error;
    revalidateClients(id);
    return { ok: 'cliente-atualizado', path };
  });
}

export async function deleteClientAction(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const path = isUuid(id) ? `${BASE}/${id}` : BASE;
  await runFormAction(path, async () => {
    const { estId } = await requireOwnerAction();
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { error } = await supabase.from('clients').delete().eq('id', id).eq('establishment_id', estId);
    if (error) throw error;
    revalidateClients();
    return { ok: 'cliente-removido', path: BASE };
  });
}
