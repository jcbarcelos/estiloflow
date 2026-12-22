'use server';

import { revalidatePath } from 'next/cache';
import { AppError, extractErrorCode } from '@/lib/errors';
import { getAppointmentClientEmail, notifyBookingCanceled, notifyBookingConfirmed, notifyBookingRescheduledByPanel } from '@/lib/notify';
import { getMyContext } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { isValidDateKey, isValidEmail, isValidPhone, isUuid, normalizeEmail, normalizePhone } from '@/lib/validation';
import type { ActionState } from '@/lib/types';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function revalidateAgenda() {
  revalidatePath('/painel');
  revalidatePath('/painel/agenda');
  revalidatePath('/painel/fila');
  revalidatePath('/painel/financeiro');
  revalidatePath('/profissional');
  revalidatePath('/profissional/agenda');
  revalidatePath('/profissional/fila');
}

async function requireMember() {
  const ctx = await getMyContext();
  if (!ctx) throw new AppError('SEM_ACESSO');
  const membership = ctx.memberships.find((m) => m.role === 'owner') ?? ctx.memberships.find((m) => m.role === 'professional');
  if (!membership) throw new AppError('SEM_PERMISSAO');
  return { ctx, membership };
}

/** Cria uma marcação pelo painel (proprietário) ou modo profissional (própria agenda). */
export async function createAppointmentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const { membership } = await requireMember();
    if (!membership.access.allowed) throw new AppError('ACESSO_BLOQUEADO');

    const serviceId = String(formData.get('service_id') ?? '');
    let professionalId = String(formData.get('professional_id') ?? '');
    const startsAtRaw = String(formData.get('starts_at') ?? '');
    const clientIdRaw = String(formData.get('client_id') ?? '');
    const clientName = String(formData.get('client_name') ?? '').trim();
    const rawPhone = String(formData.get('client_phone') ?? '');
    const email = normalizeEmail(String(formData.get('client_email') ?? ''));
    const birthdateRaw = String(formData.get('client_birthdate') ?? '').trim();
    const notes = String(formData.get('notes') ?? '').trim();

    if (!isUuid(serviceId) || !isUuid(professionalId)) throw new AppError('DADOS_INVALIDOS');
    if (membership.role === 'professional') {
      if (!membership.professional_id) throw new AppError('SEM_PERMISSAO');
      professionalId = membership.professional_id;
    }
    const startsAt = new Date(startsAtRaw);
    if (!startsAtRaw || Number.isNaN(startsAt.getTime())) throw new AppError('HORARIO_INDISPONIVEL');
    if (birthdateRaw && !isValidDateKey(birthdateRaw)) throw new AppError('DATA_NASCIMENTO_INVALIDA');
    if (email && !isValidEmail(email)) throw new AppError('EMAIL_INVALIDO');
    if (rawPhone && !isValidPhone(rawPhone)) throw new AppError('TELEFONE_INVALIDO');

    let clientId: string | null = null;
    if (clientIdRaw) {
      if (!isUuid(clientIdRaw)) throw new AppError('CLIENTE_INVALIDO');
      clientId = clientIdRaw;
    } else {
      if (clientName.length < 2) throw new AppError('NOME_INVALIDO');
      if (!rawPhone.trim() && !email) throw new AppError('CONTATO_OBRIGATORIO');
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc('create_panel_booking', {
      p_establishment_id: membership.establishment_id,
      p_service_id: serviceId,
      p_professional_id: professionalId,
      p_starts_at: startsAt.toISOString(),
      p_client_name: clientName,
      p_phone: rawPhone ? normalizePhone(rawPhone) : null,
      p_email: email || null,
      p_birthdate: birthdateRaw || null,
      p_notes: notes,
      p_client_id: clientId,
    });
    if (error) throw error;
    const result = data as { appointment_id: string; manage_token?: string };
    if (result?.manage_token && (email || clientId)) {
      try {
        await notifyBookingConfirmed(result.appointment_id, result.manage_token);
      } catch (mailError) {
        console.error('[agenda] falha ao enviar confirmação', mailError);
      }
    }
    revalidateAgenda();
    return { ok: true, code: 'agendamento-criado' };
  } catch (e) {
    return { ok: false, code: extractErrorCode(e) };
  }
}

/** Conclui, cancela ou registra ausência de um agendamento. */
export async function updateAppointmentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const { membership } = await requireMember();
    const appointmentId = String(formData.get('appointment_id') ?? '');
    const status = String(formData.get('status') ?? '');
    const reason = String(formData.get('reason') ?? '');
    if (!isUuid(appointmentId) || !['completed', 'canceled', 'no_show'].includes(status)) throw new AppError('DADOS_INVALIDOS');

    const supabase = await createClient();
    const { error } = await supabase.rpc('update_appointment_status', {
      p_appointment_id: appointmentId,
      p_status: status,
      p_reason: reason || null,
    });
    if (error) throw error;

    if (status === 'canceled') {
      try {
        const contact = await getAppointmentClientEmail(appointmentId);
        if (contact?.email) {
          await notifyBookingCanceled(appointmentId, membership.role === 'owner' ? 'establishment' : 'professional');
        }
      } catch (mailError) {
        console.error('[agenda] falha ao avisar cancelamento', mailError);
      }
    }
    revalidateAgenda();
    const code = status === 'completed' ? 'agendamento-concluido' : status === 'canceled' ? 'agendamento-cancelado' : 'agendamento-no-show';
    return { ok: true, code };
  } catch (e) {
    return { ok: false, code: extractErrorCode(e) };
  }
}

/** Remarca um agendamento existente pelo painel/modo profissional. */
export async function rescheduleAppointmentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const { membership } = await requireMember();
    if (!membership.access.allowed) throw new AppError('ACESSO_BLOQUEADO');
    const appointmentId = String(formData.get('appointment_id') ?? '');
    const startsRaw = String(formData.get('starts_at') ?? '');
    if (!isUuid(appointmentId) || !startsRaw) throw new AppError('DADOS_INVALIDOS');
    const startsAt = new Date(startsRaw);
    if (Number.isNaN(startsAt.getTime())) throw new AppError('HORARIO_INDISPONIVEL');

    const supabase = await createClient();
    const { data: before } = await supabase
      .from('appointments')
      .select('starts_at')
      .eq('id', appointmentId)
      .maybeSingle();

    const { error } = await supabase.rpc('reschedule_appointment_panel', {
      p_appointment_id: appointmentId,
      p_starts_at: startsAt.toISOString(),
    });
    if (error) throw error;

    if (before?.starts_at) {
      try {
        await notifyBookingRescheduledByPanel(appointmentId, before.starts_at);
      } catch (mailError) {
        console.error('[agenda] falha ao avisar remarcação', mailError);
      }
    }
    revalidateAgenda();
    return { ok: true, code: 'agendamento-remarcado' };
  } catch (e) {
    return { ok: false, code: extractErrorCode(e) };
  }
}
