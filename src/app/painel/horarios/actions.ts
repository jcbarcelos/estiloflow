'use server';

import { revalidatePath } from 'next/cache';
import { runFormAction } from '@/lib/actions';
import { AppError } from '@/lib/errors';
import { requireOwnerAction } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { COMMON_TIMEZONES } from '@/lib/datetime';
import { isUuid, isValidDateKey, isValidTime, parseIntSafe } from '@/lib/validation';

const BASE = '/painel/horarios';

function revalidateCalendar() {
  revalidatePath('/painel/horarios');
  revalidatePath('/painel/equipe');
  revalidatePath('/painel/agenda');
  revalidatePath('/painel');
}

function parseTimes(formData: FormData) {
  const opens = String(formData.get('opens_at') ?? '').trim();
  const closes = String(formData.get('closes_at') ?? '').trim();
  if (!isValidTime(opens) || !isValidTime(closes)) throw new AppError('HORARIO_INVALIDO');
  if (closes <= opens) throw new AppError('HORARIO_INVALIDO');
  return { opens_at: opens, closes_at: closes };
}

export async function addBusinessHoursAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const weekday = Number(formData.get('weekday'));
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) throw new AppError('DADOS_INVALIDOS');
    const { opens_at, closes_at } = parseTimes(formData);
    const supabase = await createClient();
    const { error } = await supabase.from('business_hours').insert({ establishment_id: estId, weekday, opens_at, closes_at });
    if (error) throw error;
    revalidateCalendar();
    return 'horario-adicionado';
  });
}

export async function updateBusinessHoursAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const id = String(formData.get('id') ?? '');
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const { opens_at, closes_at } = parseTimes(formData);
    const supabase = await createClient();
    const { error } = await supabase.from('business_hours').update({ opens_at, closes_at }).eq('id', id).eq('establishment_id', estId);
    if (error) throw error;
    revalidateCalendar();
    return 'config-atualizada';
  });
}

export async function removeBusinessHoursAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const id = String(formData.get('id') ?? '');
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { error } = await supabase.from('business_hours').delete().eq('id', id).eq('establishment_id', estId);
    if (error) throw error;
    revalidateCalendar();
    return 'horario-removido';
  });
}

export async function addHolidayAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const date = String(formData.get('date') ?? '');
    const name = String(formData.get('name') ?? '').trim().slice(0, 120);
    if (!isValidDateKey(date)) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { error } = await supabase.from('holidays').insert({ establishment_id: estId, date, name });
    if (error) {
      if (error.code === '23505') throw new AppError('HORARIO_JA_CADASTRADO');
      throw error;
    }
    revalidateCalendar();
    return 'feriado-adicionado';
  });
}

export async function removeHolidayAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const id = String(formData.get('id') ?? '');
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { error } = await supabase.from('holidays').delete().eq('id', id).eq('establishment_id', estId);
    if (error) throw error;
    revalidateCalendar();
    return 'feriado-removido';
  });
}

export async function updateBookingRulesAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const timezone = String(formData.get('timezone') ?? '').trim();
    const slotInterval = parseIntSafe(formData.get('slot_interval_minutes'), 0);
    const minNotice = parseIntSafe(formData.get('min_notice_minutes'), -1);
    const cancelWindow = parseIntSafe(formData.get('cancel_window_minutes'), -1);
    const maxAdvance = parseIntSafe(formData.get('max_advance_days'), 0);
    if (!COMMON_TIMEZONES.some((z) => z.value === timezone)) throw new AppError('DADOS_INVALIDOS');
    if (slotInterval < 5 || slotInterval > 120) throw new AppError('DADOS_INVALIDOS');
    if (minNotice < 0 || minNotice > 10080) throw new AppError('DADOS_INVALIDOS');
    if (cancelWindow < 0 || cancelWindow > 10080) throw new AppError('DADOS_INVALIDOS');
    if (maxAdvance < 1 || maxAdvance > 365) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { error } = await supabase
      .from('establishments')
      .update({
        timezone,
        slot_interval_minutes: slotInterval,
        min_notice_minutes: minNotice,
        cancel_window_minutes: cancelWindow,
        max_advance_days: maxAdvance,
      })
      .eq('id', estId);
    if (error) throw error;
    revalidateCalendar();
    revalidatePath('/painel/configuracoes');
    return 'regras-atualizadas';
  });
}
