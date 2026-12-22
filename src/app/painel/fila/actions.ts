'use server';

import { revalidatePath } from 'next/cache';
import { getMyContext } from '@/lib/auth';
import { AppError, extractErrorCode } from '@/lib/errors';
import { createClient } from '@/lib/supabase/server';
import { isUuid, isValidPhone, normalizePhone } from '@/lib/validation';
import type { ActionState } from '@/lib/types';

async function requireMember() {
  const ctx = await getMyContext();
  if (!ctx) throw new AppError('SEM_ACESSO');
  const membership = ctx.memberships.find((m) => m.role === 'owner') ?? ctx.memberships.find((m) => m.role === 'professional');
  if (!membership) throw new AppError('SEM_PERMISSAO');
  return { ctx, membership };
}

function revalidateQueue() {
  revalidatePath('/painel');
  revalidatePath('/painel/fila');
  revalidatePath('/profissional');
  revalidatePath('/profissional/fila');
}

/** Adiciona uma pessoa à fila de espera (ordem de chegada). */
export async function addQueueAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const { ctx, membership } = await requireMember();
    if (!membership.access.allowed) throw new AppError('ACESSO_BLOQUEADO');
    const clientName = String(formData.get('client_name') ?? '').trim();
    const rawPhone = String(formData.get('client_phone') ?? '').trim();
    const serviceId = String(formData.get('service_id') ?? '');
    let professionalId = String(formData.get('professional_id') ?? '');
    const notes = String(formData.get('notes') ?? '').trim();

    if (clientName.length < 2 || clientName.length > 120) throw new AppError('NOME_INVALIDO');
    if (rawPhone && !isValidPhone(rawPhone)) throw new AppError('TELEFONE_INVALIDO');
    if (serviceId && !isUuid(serviceId)) throw new AppError('SERVICO_INVALIDO');
    if (membership.role === 'professional') professionalId = membership.professional_id ?? '';
    if (professionalId && !isUuid(professionalId)) throw new AppError('PROFISSIONAL_INVALIDO');

    const supabase = await createClient();
    const { error } = await supabase.from('queue_entries').insert({
      establishment_id: membership.establishment_id,
      client_name: clientName,
      client_phone: rawPhone ? normalizePhone(rawPhone) : null,
      service_id: serviceId || null,
      professional_id: professionalId || null,
      notes: notes.slice(0, 300),
      status: 'waiting',
      created_by: ctx.user_id,
    });
    if (error) throw error;
    revalidateQueue();
    return { ok: true, code: 'fila-adicionada' };
  } catch (e) {
    return { ok: false, code: extractErrorCode(e) };
  }
}

/** Atualiza o status de uma entrada da fila. */
export async function updateQueueAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const { membership } = await requireMember();
    if (!membership.access.allowed) throw new AppError('ACESSO_BLOQUEADO');
    const id = String(formData.get('entry_id') ?? '');
    const status = String(formData.get('status') ?? '');
    if (!isUuid(id) || !['waiting', 'in_service', 'done', 'left'].includes(status)) throw new AppError('DADOS_INVALIDOS');

    const supabase = await createClient();
    const patch: Record<string, unknown> = { status };
    if (status === 'in_service') patch.started_at = new Date().toISOString();
    if (status === 'done') patch.finished_at = new Date().toISOString();
    if (status === 'waiting') {
      patch.started_at = null;
      patch.finished_at = null;
    }
    const { data, error } = await supabase
      .from('queue_entries')
      .update(patch)
      .eq('id', id)
      .eq('establishment_id', membership.establishment_id)
      .select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new AppError('NAO_ENCONTRADO');
    revalidateQueue();
    return { ok: true, code: 'fila-atualizada' };
  } catch (e) {
    return { ok: false, code: extractErrorCode(e) };
  }
}

/** Remove uma entrada da fila (somente proprietário; imposto pela RLS). */
export async function removeQueueAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const { membership } = await requireMember();
    if (membership.role !== 'owner') throw new AppError('SEM_PERMISSAO');
    const id = String(formData.get('entry_id') ?? '');
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { error } = await supabase.from('queue_entries').delete().eq('id', id).eq('establishment_id', membership.establishment_id);
    if (error) throw error;
    revalidateQueue();
    return { ok: true, code: 'fila-atualizada' };
  } catch (e) {
    return { ok: false, code: extractErrorCode(e) };
  }
}
