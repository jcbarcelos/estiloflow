'use server';

import { revalidatePath } from 'next/cache';
import { AppError, extractErrorCode } from '@/lib/errors';
import { notifyBookingCanceled, notifyBookingRescheduledByPanel } from '@/lib/notify';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/validation';
import type { ActionState } from '@/lib/types';

function refresh() {
  revalidatePath('/cliente');
  revalidatePath('/meus-agendamentos');
}

export async function clientConfirmBookingAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const id = String(formData.get('appointment_id') ?? '');
    if (!isUuid(id)) throw new AppError('AGENDAMENTO_NAO_ENCONTRADO');
    const supabase = await createClient();
    const { error } = await supabase.rpc('client_confirm_booking', { p_appointment_id: id });
    if (error) throw error;
    refresh();
    return { ok: true, code: 'agendamento-confirmado' };
  } catch (e) {
    return { ok: false, code: extractErrorCode(e) };
  }
}

export async function clientCancelBookingAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const id = String(formData.get('appointment_id') ?? '');
    const reason = String(formData.get('reason') ?? '').trim().slice(0, 300);
    if (!isUuid(id)) throw new AppError('AGENDAMENTO_NAO_ENCONTRADO');
    const supabase = await createClient();
    const { error } = await supabase.rpc('client_cancel_booking', { p_appointment_id: id, p_reason: reason || null });
    if (error) throw error;
    try {
      await notifyBookingCanceled(id, 'client');
    } catch (mailError) {
      console.error('[cliente] falha ao avisar cancelamento', mailError);
    }
    refresh();
    return { ok: true, code: 'agendamento-cancelado' };
  } catch (e) {
    return { ok: false, code: extractErrorCode(e) };
  }
}

export async function clientRescheduleBookingAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const id = String(formData.get('appointment_id') ?? '');
    const startsRaw = String(formData.get('starts_at') ?? '');
    if (!isUuid(id) || !startsRaw) throw new AppError('DADOS_INVALIDOS');
    const startsAt = new Date(startsRaw);
    if (Number.isNaN(startsAt.getTime())) throw new AppError('HORARIO_INDISPONIVEL');

    const supabase = await createClient();
    const { data: before } = await supabase.from('appointments').select('starts_at').eq('id', id).maybeSingle();
    const { error } = await supabase.rpc('client_reschedule_booking', {
      p_appointment_id: id,
      p_starts_at: startsAt.toISOString(),
    });
    if (error) throw error;
    if (before?.starts_at) {
      try {
        await notifyBookingRescheduledByPanel(id, before.starts_at as string);
      } catch (mailError) {
        console.error('[cliente] falha ao avisar remarcação', mailError);
      }
    }
    refresh();
    return { ok: true, code: 'agendamento-remarcado' };
  } catch (e) {
    return { ok: false, code: extractErrorCode(e) };
  }
}
