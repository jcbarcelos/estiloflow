import { NextResponse } from 'next/server';
import { getMyContext, homePathForContext } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/** Entrada do PWA: leva cada usuário para a área correspondente ao seu papel. */
export async function GET() {
  const ctx = await getMyContext();
  return NextResponse.redirect(new URL(homePathForContext(ctx), process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'));
}
