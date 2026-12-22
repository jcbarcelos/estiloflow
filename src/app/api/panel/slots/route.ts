import { NextResponse, type NextRequest } from 'next/server';
import { getMyContext } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { isUuid, isValidDateKey } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/** Horários livres para o painel do proprietário e o modo profissional. */
export async function POST(request: NextRequest) {
  const ctx = await getMyContext();
  if (!ctx) return NextResponse.json({ code: 'SEM_ACESSO' }, { status: 401 });

  const membership = ctx.memberships.find((m) => m.role === 'owner') ?? ctx.memberships.find((m) => m.role === 'professional');
  if (!membership) return NextResponse.json({ code: 'SEM_PERMISSAO' }, { status: 403 });
  if (!membership.access.allowed) return NextResponse.json({ code: 'ACESSO_BLOQUEADO' }, { status: 403 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ code: 'DADOS_INVALIDOS' }, { status: 400 });
  }
  const date = String(body.date ?? '');
  const serviceId = String(body.serviceId ?? '');
  let professionalId = body.professionalId ? String(body.professionalId) : null;
  const excludeAppointmentId = body.excludeAppointmentId ? String(body.excludeAppointmentId) : null;

  if (!isValidDateKey(date) || !isUuid(serviceId)) {
    return NextResponse.json({ code: 'DADOS_INVALIDOS' }, { status: 400 });
  }
  if (membership.role === 'professional') {
    if (!membership.professional_id) return NextResponse.json({ code: 'SEM_PERMISSAO' }, { status: 403 });
    professionalId = membership.professional_id;
  } else if (professionalId && !isUuid(professionalId)) {
    return NextResponse.json({ code: 'DADOS_INVALIDOS' }, { status: 400 });
  }
  if (excludeAppointmentId && !isUuid(excludeAppointmentId)) {
    return NextResponse.json({ code: 'DADOS_INVALIDOS' }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('get_available_slots', {
    p_establishment_id: membership.establishment_id,
    p_service_id: serviceId,
    p_professional_id: professionalId,
    p_date: date,
    p_exclude_appointment_id: excludeAppointmentId,
  });
  if (error) {
    console.error('[slots painel] erro', error.message);
    return NextResponse.json({ code: 'DADOS_INVALIDOS' }, { status: 400 });
  }
  return NextResponse.json({ slots: data ?? [] }, { headers: { 'Cache-Control': 'no-store' } });
}
