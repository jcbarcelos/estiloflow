import { cookies } from 'next/headers';

export const BOOKINGS_COOKIE = 'ef_bookings';
const MAX_TOKENS = 20;

/** Lê os tokens de gerenciamento guardados no navegador (link pessoal de cada agendamento). */
export async function readBookingTokens(): Promise<string[]> {
  const store = await cookies();
  const raw = store.get(BOOKINGS_COOKIE)?.value ?? '';
  return raw
    .split(',')
    .map((t) => t.trim())
    .filter((t) => /^[a-f0-9]{48}$/i.test(t))
    .slice(0, MAX_TOKENS);
}

/** Adiciona um ou mais tokens ao cookie httpOnly (sem sobrescrever os existentes). */
export async function addBookingTokens(tokens: string[]): Promise<string[]> {
  const store = await cookies();
  const current = await readBookingTokens();
  const merged = [...new Set([...tokens, ...current])].slice(0, MAX_TOKENS);
  store.set(BOOKINGS_COOKIE, merged.join(','), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
  return merged;
}
