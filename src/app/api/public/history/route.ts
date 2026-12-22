import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { addBookingTokens } from '@/lib/booking-cookie';
import { AppError, extractErrorCode } from '@/lib/errors';
import { sha256Hex } from '@/lib/invites';
import { consumeEmailCode, verifyEmailCode } from '@/lib/otp';
import { createAdminClient } from '@/lib/supabase/admin';
import { isUuid, isValidEmail, normalizeEmail } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/**
 * Recupera o histórico de agendamentos por e-mail após confirmação por código.
 * Para agendamentos futuros ainda ativos, gera um novo link pessoal de gestão
 * (o token só é conhecido pelo cliente) e guarda no cookie deste navegador.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) throw new AppError('DADOS_INVALIDOS');
    const email = normalizeEmail(String(body.email ?? ''));
    const verifyId = String(body.verifyId ?? '');
    const code = String(body.code ?? '').replace(/\s+/g, '');
    if (!isValidEmail(email)) throw new AppError('EMAIL_INVALIDO');
    if (!isUuid(verifyId) || !/^\d{6}$/.test(code)) throw new AppError('CODIGO_INVALIDO');

    const row = await verifyEmailCode({ id: verifyId, purpose: 'history_lookup', email, code });
    const admin = createAdminClient();

    const { data: clients } = await admin.from('clients').select('id').eq('email', email).limit(50);
    const clientIds = ((clients ?? []) as { id: string }[]).map((c) => c.id);
    if (clientIds.length === 0) {
      await consumeEmailCode(row.id);
      return NextResponse.json({ bookings: [] });
    }

    const { data: appts } = await admin
      .from('appointments')
      .select(
        'id,status,starts_at,ends_at,service_name,price_cents,covered_by_club,client_confirmed_at,reschedule_count,canceled_at,establishment_id,establishments(name,slug,timezone,logo_url,primary_color,secondary_color,background_color,phone,whatsapp,address_street,address_number,address_neighborhood,address_city,address_state),professionals(first_name,last_name)',
      )
      .in('client_id', clientIds)
      .order('starts_at', { ascending: false })
      .limit(60);

    const tokens: string[] = [];
    const now = Date.now();
    const bookings = [] as Array<Record<string, unknown>>;
    for (const a of appts ?? []) {
      let token: string | null = null;
      const upcoming = a.status === 'scheduled' && new Date(a.starts_at).getTime() > now;
      if (upcoming) {
        token = crypto.randomBytes(24).toString('hex');
        const { error } = await admin.from('appointments').update({ manage_token_hash: sha256Hex(token) }).eq('id', a.id);
        if (!error) tokens.push(token);
        else token = null;
      }
      const prof = a.professionals as unknown as { first_name: string; last_name: string } | null;
      const est = a.establishments as unknown as Record<string, unknown> | null;
      bookings.push({
        id: a.id,
        status: a.status,
        starts_at: a.starts_at,
        ends_at: a.ends_at,
        service_name: a.service_name,
        price_cents: a.price_cents,
        covered_by_club: a.covered_by_club,
        client_confirmed_at: a.client_confirmed_at,
        reschedule_count: a.reschedule_count,
        canceled_at: a.canceled_at,
        professional_name: prof ? `${prof.first_name} ${prof.last_name}`.trim() : '',
        manage_token: token,
        manage_url: token ? `/agendamento/${token}` : null,
        establishment: est
          ? {
              name: est.name,
              slug: est.slug,
              timezone: est.timezone,
              logo_url: est.logo_url,
              primary_color: est.primary_color,
              secondary_color: est.secondary_color,
              background_color: est.background_color,
              phone: est.phone,
              whatsapp: est.whatsapp,
            }
          : null,
      });
    }

    await consumeEmailCode(row.id);
    if (tokens.length > 0) await addBookingTokens(tokens);
    return NextResponse.json({ bookings }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return NextResponse.json({ code: extractErrorCode(e) }, { status: 400 });
  }
}
