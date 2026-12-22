import { NextResponse, type NextRequest } from 'next/server';
import { sha256Hex } from '@/lib/invites';
import { createAdminClient } from '@/lib/supabase/admin';
import { createAnonClient, createClient } from '@/lib/supabase/server';
import { isUuid, isValidDateKey } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/** Horários livres para agendamento público (ou remarcação via token). */
export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ code: 'DADOS_INVALIDOS' }, { status: 400 });
  }

  const date = String(body.date ?? '');
  let establishmentId = String(body.establishmentId ?? '');
  let serviceId = String(body.serviceId ?? '');
  let professionalId = body.professionalId ? String(body.professionalId) : null;
  let excludeAppointmentId: string | null = null;

  if (!isValidDateKey(date) || !isUuid(serviceId)) {
    return NextResponse.json({ code: 'DADOS_INVALIDOS' }, { status: 400 });
  }
  if (professionalId && !isUuid(professionalId)) {
    return NextResponse.json({ code: 'DADOS_INVALIDOS' }, { status: 400 });
  }

  // Remarcação por token: os dados do agendamento original prevalecem.
  const excludeToken = body.excludeToken ? String(body.excludeToken) : null;
  const excludeOwnId = body.excludeAppointmentId ? String(body.excludeAppointmentId) : null;
  if (excludeToken) {
    const admin = createAdminClient();
    const { data: appt } = await admin
      .from('appointments')
      .select('id, establishment_id, service_id, professional_id')
      .eq('manage_token_hash', sha256Hex(excludeToken))
      .maybeSingle();
    if (!appt) return NextResponse.json({ code: 'AGENDAMENTO_NAO_ENCONTRADO' }, { status: 404 });
    establishmentId = appt.establishment_id;
    serviceId = appt.service_id;
    professionalId = appt.professional_id;
    excludeAppointmentId = appt.id;
  } else if (excludeOwnId && isUuid(excludeOwnId)) {
    // Cliente autenticado remarcando o próprio agendamento: valida a posse pelo perfil.
    const supabase = await createClient();
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return NextResponse.json({ code: 'AGENDAMENTO_NAO_ENCONTRADO' }, { status: 404 });
    const admin = createAdminClient();
    const { data: appt } = await admin
      .from('appointments')
      .select('id, establishment_id, service_id, professional_id, clients!inner(profile_id)')
      .eq('id', excludeOwnId)
      .maybeSingle();
    const ownerProfile = (appt?.clients as unknown as { profile_id: string | null } | null)?.profile_id ?? null;
    if (!appt || ownerProfile !== userData.user.id) {
      return NextResponse.json({ code: 'AGENDAMENTO_NAO_ENCONTRADO' }, { status: 404 });
    }
    establishmentId = appt.establishment_id;
    serviceId = appt.service_id;
    professionalId = appt.professional_id;
    excludeAppointmentId = appt.id;
  } else if (!isUuid(establishmentId)) {
    return NextResponse.json({ code: 'DADOS_INVALIDOS' }, { status: 400 });
  }

  const anon = createAnonClient();
  const { data, error } = await anon.rpc('get_available_slots', {
    p_establishment_id: establishmentId,
    p_service_id: serviceId,
    p_professional_id: professionalId,
    p_date: date,
    p_exclude_appointment_id: excludeAppointmentId,
  });
  if (error) {
    console.error('[slots públicos] erro', error.message);
    return NextResponse.json({ code: 'DADOS_INVALIDOS' }, { status: 400 });
  }
  return NextResponse.json({ slots: data ?? [] }, { headers: { 'Cache-Control': 'no-store' } });
}
