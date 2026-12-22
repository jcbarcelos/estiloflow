import { NextResponse, type NextRequest } from 'next/server';
import { addBookingTokens } from '@/lib/booking-cookie';

export const dynamic = 'force-dynamic';

/** Guarda no cookie httpOnly um token de agendamento (para "Meus agendamentos" neste navegador). */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { token?: string } | null;
  const token = String(body?.token ?? '');
  if (!/^[a-f0-9]{48}$/i.test(token)) return NextResponse.json({ ok: false }, { status: 400 });
  await addBookingTokens([token]);
  return NextResponse.json({ ok: true });
}
