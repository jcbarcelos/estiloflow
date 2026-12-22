'use server';

import { revalidatePath } from 'next/cache';
import { formatDateTimeFull } from '@/lib/datetime';
import { AppError, extractErrorCode } from '@/lib/errors';
import { notifyBookingCanceled, notifyBookingConfirmed } from '@/lib/notify';
import { createAnonClient } from '@/lib/supabase/server';
import type { BookingView } from '@/lib/types';
import type { ActionState } from '@/lib/types';

function validToken(token: string): string {
  if (!/^[a-f0-9]{48}$/i.test(token)) throw new AppError('AGENDAMENTO_NAO_ENCONTRADO');
  return token;
}

async function loadByToken(token: string): Promise<BookingView | null> {
  const anon = createAnonClient();
  const { data } = await anon.rpc('get_booking_by_token', { p_token: token });
  return (data as BookingView | null) ?? null;
}

/** Confirma presença pelo link pessoal. */
export async function confirmBookingAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const token = validToken(String(formData.get('token') ?? ''));
    const anon = createAnonClient();
    const { error } = await anon.rpc('confirm_booking_by_token', { p_token: token });
    if (error) throw error;
    revalidatePath(`/agendamento/${token}`);
    revalidatePath('/cliente');
    return { ok: true, code: 'agendamento-confirmado' };
  } catch (e) {
    return { ok: false, code: extractErrorCode(e) };
  }
}

/** Cancela o agendamento respeitando o prazo configurado pelo estabelecimento. */
export async function cancelBookingAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const token = validToken(String(formData.get('token') ?? ''));
    const reason = String(formData.get('reason') ?? '').trim().slice(0, 300);
    const anon = createAnonClient();
    const { data, error } = await anon.rpc('cancel_booking_by_token', { p_token: token, p_reason: reason || null });
    if (error) throw error;
    const booking = data as BookingView | null;
    if (booking?.id) {
      try {
        await notifyBookingCanceled(booking.id, 'client', token);
      } catch (mailError) {
        console.error('[agendamento] falha ao avisar cancelamento', mailError);
      }
    }
    revalidatePath(`/agendamento/${token}`);
    revalidatePath('/cliente');
    revalidatePath('/meus-agendamentos');
    return { ok: true, code: 'agendamento-cancelado' };
  } catch (e) {
    return { ok: false, code: extractErrorCode(e) };
  }
}

/** Remarca para um novo horário livre do mesmo serviço e profissional. */
export async function rescheduleBookingAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const token = validToken(String(formData.get('token') ?? ''));
    const startsRaw = String(formData.get('starts_at') ?? '');
    if (!startsRaw) throw new AppError('HORARIO_INDISPONIVEL');
    const startsAt = new Date(startsRaw);
    if (Number.isNaN(startsAt.getTime())) throw new AppError('HORARIO_INDISPONIVEL');

    const before = await loadByToken(token);
    if (!before) throw new AppError('AGENDAMENTO_NAO_ENCONTRADO');

    const anon = createAnonClient();
    const { data, error } = await anon.rpc('reschedule_booking_by_token', { p_token: token, p_starts_at: startsAt.toISOString() });
    if (error) throw error;
    const booking = (data as BookingView | null) ?? before;
    try {
      await notifyBookingConfirmed(booking.id, token, {
        rescheduledFromLabel: formatDateTimeFull(before.starts_at, before.establishment.timezone),
      });
    } catch (mailError) {
      console.error('[agendamento] falha ao avisar remarcação', mailError);
    }
    revalidatePath(`/agendamento/${token}`);
    revalidatePath('/cliente');
    revalidatePath('/meus-agendamentos');
    return { ok: true, code: 'agendamento-remarcado' };
  } catch (e) {
    return { ok: false, code: extractErrorCode(e) };
  }
}
