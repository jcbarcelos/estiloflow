import { NextResponse, type NextRequest } from 'next/server';
import { addBookingTokens } from '@/lib/booking-cookie';
import { AppError, extractErrorCode } from '@/lib/errors';
import { notifyBookingConfirmed } from '@/lib/notify';
import { consumeEmailCode, verifyEmailCode } from '@/lib/otp';
import { createAnonClient, createClient } from '@/lib/supabase/server';
import { isUuid, isValidDateKey, isValidEmail, isValidPhone, normalizeEmail, normalizePhone } from '@/lib/validation';

export const dynamic = 'force-dynamic';

interface BookingPayload {
  establishmentId: string;
  serviceId: string;
  professionalId: string;
  startsAt: string;
  clientName: string;
  birthdate: string;
  phone: string;
  email: string;
  notes: string;
}

function parsePayload(raw: Record<string, unknown>, email: string): BookingPayload {
  const p: BookingPayload = {
    establishmentId: String(raw.establishmentId ?? ''),
    serviceId: String(raw.serviceId ?? ''),
    professionalId: String(raw.professionalId ?? ''),
    startsAt: String(raw.startsAt ?? ''),
    clientName: String(raw.clientName ?? '').trim(),
    birthdate: String(raw.birthdate ?? ''),
    phone: String(raw.phone ?? ''),
    email,
    notes: String(raw.notes ?? '').trim().slice(0, 500),
  };
  if (!isUuid(p.establishmentId) || !isUuid(p.serviceId) || !isUuid(p.professionalId)) throw new AppError('DADOS_INVALIDOS');
  if (p.clientName.length < 2 || p.clientName.length > 120) throw new AppError('NOME_INVALIDO');
  if (!isValidDateKey(p.birthdate)) throw new AppError('DATA_NASCIMENTO_INVALIDA');
  if (!isValidPhone(p.phone)) throw new AppError('TELEFONE_INVALIDO');
  if (!isValidEmail(p.email)) throw new AppError('EMAIL_INVALIDO');
  const dt = new Date(p.startsAt);
  if (!p.startsAt || Number.isNaN(dt.getTime())) throw new AppError('HORARIO_INDISPONIVEL');
  p.startsAt = dt.toISOString();
  return p;
}

/**
 * Cria um agendamento público (visitante ou cliente logado).
 * Visitante: exige código OTP de e-mail (verifyId + code) emitido por /api/public/codes.
 * Cliente logado: dispensa OTP e vincula o agendamento ao perfil automaticamente.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) throw new AppError('DADOS_INVALIDOS');

    // Sessão existente? (cliente logado)
    let loggedUser: { id: string; email: string | null } | null = null;
    try {
      const supabase = await createClient();
      const { data } = await supabase.auth.getUser();
      if (data.user) loggedUser = { id: data.user.id, email: data.user.email ?? null };
    } catch {
      loggedUser = null;
    }

    let payload: BookingPayload;
    let codeId: string | null = null;

    if (loggedUser?.email) {
      payload = parsePayload(body, normalizeEmail(loggedUser.email));
    } else {
      const email = normalizeEmail(String(body.email ?? ''));
      const verifyId = String(body.verifyId ?? '');
      const code = String(body.code ?? '').replace(/\s+/g, '');
      if (!isValidEmail(email)) throw new AppError('EMAIL_INVALIDO');
      if (!isUuid(verifyId) || !/^\d{6}$/.test(code)) throw new AppError('CODIGO_INVALIDO');
      const row = await verifyEmailCode({ id: verifyId, purpose: 'guest_booking', email, code });
      const stored = (row.payload ?? {}) as Record<string, unknown>;
      // Os dados da reserva vêm do payload assinado no envio do código (não do corpo da requisição).
      if (!stored.establishmentId) throw new AppError('DADOS_INVALIDOS');
      payload = parsePayload(stored, email);
      codeId = row.id;
    }

    const rpcParams = {
      p_establishment_id: payload.establishmentId,
      p_service_id: payload.serviceId,
      p_professional_id: payload.professionalId,
      p_starts_at: payload.startsAt,
      p_client_name: payload.clientName,
      p_birthdate: payload.birthdate,
      p_phone: normalizePhone(payload.phone),
      p_email: payload.email,
      p_notes: payload.notes,
    };

    let data: unknown = null;
    let error: unknown = null;
    if (loggedUser) {
      const supabase = await createClient();
      const res = await supabase.rpc('create_public_booking', rpcParams);
      data = res.data;
      error = res.error;
    } else {
      const anon = createAnonClient();
      const res = await anon.rpc('create_public_booking', rpcParams);
      data = res.data;
      error = res.error;
    }
    if (error) throw error;

    const result = data as { appointment_id: string; manage_token: string; starts_at: string; service_name: string };
    if (!result?.appointment_id || !result?.manage_token) throw new AppError('DADOS_INVALIDOS');

    if (codeId) await consumeEmailCode(codeId);
    await addBookingTokens([result.manage_token]);

    try {
      await notifyBookingConfirmed(result.appointment_id, result.manage_token);
    } catch (mailError) {
      console.error('[agendamento público] falha ao enviar confirmação', mailError);
    }

    return NextResponse.json(
      {
        appointment_id: result.appointment_id,
        starts_at: result.starts_at,
        service_name: result.service_name,
        manage_url: `/agendamento/${result.manage_token}`,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    const code = extractErrorCode(e);
    const status = code === 'HORARIO_INDISPONIVEL' ? 409 : code === 'ESTABELECIMENTO_INDISPONIVEL' ? 403 : 400;
    return NextResponse.json({ code }, { status });
  }
}
