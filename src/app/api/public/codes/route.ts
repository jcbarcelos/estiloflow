import { NextResponse, type NextRequest } from 'next/server';
import { bookingCodeTemplate, historyCodeTemplate } from '@/lib/email-templates';
import { sendEmail } from '@/lib/email';
import { AppError, extractErrorCode } from '@/lib/errors';
import { emailCodeRateRemaining, issueEmailCode } from '@/lib/otp';
import { createAdminClient } from '@/lib/supabase/admin';
import { isUuid, isValidDateKey, isValidEmail, isValidPhone, normalizeEmail, normalizePhone } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/**
 * Envia um código OTP de 6 dígitos por e-mail.
 * - guest_booking: confirma o e-mail de quem agenda sem conta e guarda os dados da reserva.
 * - history_lookup: confirma o e-mail para recuperar o histórico de agendamentos.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) throw new AppError('DADOS_INVALIDOS');
    const purpose = String(body.purpose ?? '');
    const email = normalizeEmail(String(body.email ?? ''));
    if (!isValidEmail(email)) throw new AppError('EMAIL_INVALIDO');

    const remaining = await emailCodeRateRemaining(email, purpose === 'history_lookup' ? 'history_lookup' : 'guest_booking');
    if (remaining > 0) throw new AppError('MUITAS_SOLICITACOES');

    if (purpose === 'history_lookup') {
      const issued = await issueEmailCode({ purpose: 'history_lookup', email, payload: {} });
      const mail = await sendEmail({ to: email, template: 'history_code', content: historyCodeTemplate(issued.code) });
      if (!mail.sent) throw new AppError('EMAIL_ENVIO_FALHOU');
      return NextResponse.json({
        verifyId: issued.id,
        devCode: mail.dev ? issued.code : undefined,
        expiresInSeconds: 900,
      });
    }

    if (purpose === 'guest_booking') {
      const establishmentId = String(body.establishmentId ?? '');
      const serviceId = String(body.serviceId ?? '');
      const professionalId = String(body.professionalId ?? '');
      const startsAtRaw = String(body.startsAt ?? '');
      const clientName = String(body.clientName ?? '').trim();
      const birthdate = String(body.birthdate ?? '');
      const rawPhone = String(body.phone ?? '');
      const notes = String(body.notes ?? '').trim().slice(0, 500);

      if (!isUuid(establishmentId) || !isUuid(serviceId) || !isUuid(professionalId)) throw new AppError('DADOS_INVALIDOS');
      if (clientName.length < 2 || clientName.length > 120) throw new AppError('NOME_INVALIDO');
      if (!isValidDateKey(birthdate)) throw new AppError('DATA_NASCIMENTO_INVALIDA');
      if (!isValidPhone(rawPhone)) throw new AppError('TELEFONE_INVALIDO');
      const startsAt = new Date(startsAtRaw);
      if (!startsAtRaw || Number.isNaN(startsAt.getTime())) throw new AppError('HORARIO_INDISPONIVEL');

      const admin = createAdminClient();
      const { data: est } = await admin.from('establishments').select('id,name').eq('id', establishmentId).maybeSingle();
      if (!est) throw new AppError('ESTABELECIMENTO_INDISPONIVEL');

      const payload = {
        establishmentId,
        serviceId,
        professionalId,
        startsAt: startsAt.toISOString(),
        clientName,
        birthdate,
        phone: normalizePhone(rawPhone),
        notes,
      };
      const issued = await issueEmailCode({ purpose: 'guest_booking', email, payload });
      const mail = await sendEmail({
        to: email,
        template: 'booking_code',
        content: bookingCodeTemplate(est.name, issued.code),
      });
      if (!mail.sent) throw new AppError('EMAIL_ENVIO_FALHOU');
      return NextResponse.json({
        verifyId: issued.id,
        devCode: mail.dev ? issued.code : undefined,
        expiresInSeconds: 900,
      });
    }

    throw new AppError('DADOS_INVALIDOS');
  } catch (e) {
    const code = extractErrorCode(e);
    const status = code === 'MUITAS_SOLICITACOES' ? 429 : code === 'EMAIL_ENVIO_FALHOU' ? 502 : 400;
    return NextResponse.json({ code }, { status });
  }
}
export const runtime = 'nodejs';
