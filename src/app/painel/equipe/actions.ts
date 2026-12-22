'use server';

import { revalidatePath } from 'next/cache';
import { runFormAction } from '@/lib/actions';
import { AppError } from '@/lib/errors';
import { requireOwnerAction } from '@/lib/guards';
import { createAndSendInvite } from '@/lib/invites';
import { createClient } from '@/lib/supabase/server';
import { localToIso } from '@/lib/datetime';
import {
  isUuid,
  isValidDateKey,
  isValidEmail,
  isValidHexColor,
  isValidPhone,
  isValidTime,
  normalizeEmail,
  normalizePhone,
} from '@/lib/validation';

const BASE = '/painel/equipe';

function revalidateTeam(profId?: string) {
  revalidatePath('/painel/equipe');
  if (profId) revalidatePath(`/painel/equipe/${profId}`);
  revalidatePath('/painel/horarios');
  revalidatePath('/painel/agenda');
  revalidatePath('/painel');
}

function parseProfessional(formData: FormData) {
  const first_name = String(formData.get('first_name') ?? '').trim();
  const last_name = String(formData.get('last_name') ?? '').trim();
  const email = normalizeEmail(String(formData.get('email') ?? ''));
  const rawWhats = String(formData.get('whatsapp') ?? '').trim();
  const bio = String(formData.get('bio') ?? '').trim().slice(0, 600);
  const color = String(formData.get('color') ?? '#5B2A4E').trim();
  const active = formData.get('active') === 'on' || formData.get('active') === 'true';
  if (first_name.length < 2 || first_name.length > 60) throw new AppError('NOME_INVALIDO');
  if (last_name.length > 60) throw new AppError('NOME_INVALIDO');
  if (!isValidEmail(email)) throw new AppError('EMAIL_INVALIDO');
  if (rawWhats && !isValidPhone(rawWhats)) throw new AppError('TELEFONE_INVALIDO');
  if (!isValidHexColor(color)) throw new AppError('COR_INVALIDA');
  return {
    first_name,
    last_name,
    email,
    whatsapp: rawWhats ? normalizePhone(rawWhats) : null,
    bio,
    color: color.toUpperCase(),
    active,
  };
}

export async function createProfessionalAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const data = parseProfessional(formData);
    const supabase = await createClient();
    const { data: prof, error } = await supabase
      .from('professionals')
      .insert({ establishment_id: estId, ...data })
      .select('id')
      .single();
    if (error) {
      if (error.code === '23505') throw new AppError('DADOS_INVALIDOS');
      throw error;
    }
    revalidateTeam();
    return { ok: 'profissional-criado', path: `/painel/equipe/${prof.id}` };
  });
}

export async function updateProfessionalAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const id = String(formData.get('id') ?? '');
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const data = parseProfessional(formData);
    const supabase = await createClient();
    const { error } = await supabase.from('professionals').update(data).eq('id', id).eq('establishment_id', estId);
    if (error) {
      if (error.code === '23505') throw new AppError('DADOS_INVALIDOS');
      throw error;
    }
    revalidateTeam(id);
    return { ok: 'profissional-atualizado', path: `${BASE}/${id}` };
  });
}

export async function deleteProfessionalAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const id = String(formData.get('id') ?? '');
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { error } = await supabase.from('professionals').delete().eq('id', id).eq('establishment_id', estId);
    if (error) throw error;
    revalidateTeam();
    return 'profissional-removido';
  });
}

export async function saveProfessionalServicesAction(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  await runFormAction(isUuid(id) ? `${BASE}/${id}` : BASE, async () => {
    const { estId } = await requireOwnerAction();
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const ids = formData
      .getAll('service_ids')
      .map((v) => String(v))
      .filter((v) => isUuid(v));

    const supabase = await createClient();
    // Garante que o profissional e os serviços pertencem ao mesmo estabelecimento.
    const { data: prof } = await supabase.from('professionals').select('id').eq('id', id).eq('establishment_id', estId).maybeSingle();
    if (!prof) throw new AppError('PROFISSIONAL_INVALIDO');
    let validIds: string[] = [];
    if (ids.length > 0) {
      const { data: svcs } = await supabase.from('services').select('id').eq('establishment_id', estId).in('id', ids);
      validIds = ((svcs ?? []) as { id: string }[]).map((s) => s.id);
    }
    const { error: delError } = await supabase.from('professional_services').delete().eq('professional_id', id).eq('establishment_id', estId);
    if (delError) throw delError;
    if (validIds.length > 0) {
      const { error: insError } = await supabase
        .from('professional_services')
        .insert(validIds.map((serviceId) => ({ professional_id: id, service_id: serviceId, establishment_id: estId })));
      if (insError) throw insError;
    }
    revalidateTeam(id);
    return { ok: 'profissional-atualizado', path: `${BASE}/${id}` };
  });
}

export async function addShiftAction(formData: FormData): Promise<void> {
  const id = String(formData.get('professional_id') ?? '');
  const fallback = isUuid(id) ? `${BASE}/${id}` : BASE;
  await runFormAction(fallback, async () => {
    const { estId } = await requireOwnerAction();
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const weekday = Number(formData.get('weekday'));
    const startsAt = String(formData.get('starts_at') ?? '').trim();
    const endsAt = String(formData.get('ends_at') ?? '').trim();
    const breakStart = String(formData.get('break_start') ?? '').trim();
    const breakEnd = String(formData.get('break_end') ?? '').trim();
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) throw new AppError('DADOS_INVALIDOS');
    if (!isValidTime(startsAt) || !isValidTime(endsAt) || endsAt <= startsAt) throw new AppError('TURNO_INVALIDO');
    if ((breakStart && !breakEnd) || (!breakStart && breakEnd)) throw new AppError('TURNO_INVALIDO');
    if (breakStart && breakEnd) {
      if (!isValidTime(breakStart) || !isValidTime(breakEnd) || breakEnd <= breakStart || breakStart < startsAt || breakEnd > endsAt) {
        throw new AppError('TURNO_INVALIDO');
      }
    }
    const supabase = await createClient();
    const { error } = await supabase.from('professional_shifts').insert({
      establishment_id: estId,
      professional_id: id,
      weekday,
      starts_at: startsAt,
      ends_at: endsAt,
      break_start: breakStart || null,
      break_end: breakEnd || null,
    });
    if (error) throw error;
    revalidateTeam(id);
    return { ok: 'turno-adicionado', path: `${BASE}/${id}` };
  });
}

export async function removeShiftAction(formData: FormData): Promise<void> {
  const id = String(formData.get('professional_id') ?? '');
  const fallback = isUuid(id) ? `${BASE}/${id}` : BASE;
  await runFormAction(fallback, async () => {
    const { estId } = await requireOwnerAction();
    const shiftId = String(formData.get('shift_id') ?? '');
    if (!isUuid(id) || !isUuid(shiftId)) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { error } = await supabase
      .from('professional_shifts')
      .delete()
      .eq('id', shiftId)
      .eq('professional_id', id)
      .eq('establishment_id', estId);
    if (error) throw error;
    revalidateTeam(id);
    return { ok: 'turno-removido', path: `${BASE}/${id}` };
  });
}

export async function addBlockAction(formData: FormData): Promise<void> {
  const id = String(formData.get('professional_id') ?? '');
  const fallback = isUuid(id) ? `${BASE}/${id}` : BASE;
  await runFormAction(fallback, async () => {
    const { estId, userId } = await requireOwnerAction();
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const date = String(formData.get('date') ?? '');
    const start = String(formData.get('start_time') ?? '');
    const end = String(formData.get('end_time') ?? '');
    const reason = String(formData.get('reason') ?? '').trim().slice(0, 200);
    if (!isValidDateKey(date)) throw new AppError('DADOS_INVALIDOS');
    if (!isValidTime(start) || !isValidTime(end) || end <= start) throw new AppError('TURNO_INVALIDO');
    const supabase = await createClient();
    const { data: est } = await supabase.from('establishments').select('timezone').eq('id', estId).single();
    const tz = (est?.timezone as string | undefined) ?? 'America/Sao_Paulo';
    const startsAt = localToIso(date, start, tz);
    const endsAt = localToIso(date, end, tz);
    const { error } = await supabase.from('schedule_blocks').insert({
      establishment_id: estId,
      professional_id: id,
      starts_at: startsAt,
      ends_at: endsAt,
      reason,
      created_by: userId,
    });
    if (error) throw error;
    revalidateTeam(id);
    return { ok: 'bloqueio-criado', path: `${BASE}/${id}` };
  });
}

export async function removeBlockAction(formData: FormData): Promise<void> {
  const id = String(formData.get('professional_id') ?? '');
  const fallback = isUuid(id) ? `${BASE}/${id}` : BASE;
  await runFormAction(fallback, async () => {
    const { estId } = await requireOwnerAction();
    const blockId = String(formData.get('block_id') ?? '');
    if (!isUuid(id) || !isUuid(blockId)) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { error } = await supabase
      .from('schedule_blocks')
      .delete()
      .eq('id', blockId)
      .eq('professional_id', id)
      .eq('establishment_id', estId);
    if (error) throw error;
    revalidateTeam(id);
    return { ok: 'bloqueio-removido', path: `${BASE}/${id}` };
  });
}

export async function sendInviteAction(formData: FormData): Promise<void> {
  const id = String(formData.get('professional_id') ?? '');
  const fallback = isUuid(id) ? `${BASE}/${id}` : BASE;
  await runFormAction(fallback, async () => {
    const { estId, userId } = await requireOwnerAction();
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { data: prof } = await supabase
      .from('professionals')
      .select('id,email,user_id')
      .eq('id', id)
      .eq('establishment_id', estId)
      .maybeSingle();
    if (!prof) throw new AppError('PROFISSIONAL_INVALIDO');
    if (prof.user_id) throw new AppError('OPERACAO_NAO_PERMITIDA');
    await createAndSendInvite({ establishmentId: estId, professionalId: id, createdBy: userId });
    revalidateTeam(id);
    return { ok: 'convite-enviado', path: `${BASE}/${id}` };
  });
}
