import { createHmac } from 'node:crypto';
import { appUrl } from './app-url';
import { createAdminClient } from './supabase/admin';

export type CampaignSegment = 'inactive' | 'birthday' | 'all';

export interface SegmentClient {
  id: string;
  name: string;
  email: string;
  birthdate: string | null;
  last_visit_at: string | null;
}

function unsubscribeSecret(): string {
  return process.env.UNSUBSCRIBE_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'estiloflow-dev-unsubscribe';
}

/** Token estável (HMAC-SHA256) que autoriza descadastrar um único cliente. */
export function unsubscribeToken(clientId: string): string {
  return createHmac('sha256', unsubscribeSecret()).update(`unsubscribe:${clientId}`).digest('hex');
}

export function unsubscribeUrl(clientId: string): string {
  return appUrl(`/descadastrar?t=${encodeURIComponent(`${clientId}.${unsubscribeToken(clientId)}`)}`);
}

/** Valida o token no formato `<uuid>.<hmac>` e retorna o id do cliente. */
export function parseUnsubscribeToken(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const [clientId, token] = raw.split('.');
  if (!clientId || !token) return null;
  const expected = unsubscribeToken(clientId);
  if (expected.length !== token.length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) diff |= expected.charCodeAt(i) ^ token.charCodeAt(i);
  return diff === 0 ? clientId : null;
}

function monthInTz(timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, month: '2-digit' }).formatToParts(new Date());
  return Number(parts.find((p) => p.type === 'month')?.value ?? new Date().getUTCMonth() + 1);
}

/**
 * Resolve os clientes elegíveis a uma campanha:
 * sempre com e-mail, com aceite de marketing, e conforme o segmento escolhido.
 */
export async function resolveSegment(
  establishmentId: string,
  segment: CampaignSegment,
  segmentDays: number,
  timeZone = 'America/Sao_Paulo',
): Promise<SegmentClient[]> {
  const admin = createAdminClient();
  const { data: clientsData } = await admin
    .from('clients')
    .select('id,name,email,birthdate,accepts_marketing')
    .eq('establishment_id', establishmentId)
    .eq('accepts_marketing', true)
    .not('email', 'is', null)
    .order('name');
  const base = ((clientsData ?? []) as Array<{ id: string; name: string; email: string | null; birthdate: string | null; accepts_marketing: boolean }>)
    .filter((c) => Boolean(c.email && c.email.trim()));

  if (segment === 'all') {
    return base.map((c) => ({ id: c.id, name: c.name, email: c.email as string, birthdate: c.birthdate, last_visit_at: null }));
  }

  if (segment === 'birthday') {
    const month = monthInTz(timeZone);
    return base
      .filter((c) => c.birthdate && Number(c.birthdate.slice(5, 7)) === month)
      .map((c) => ({ id: c.id, name: c.name, email: c.email as string, birthdate: c.birthdate, last_visit_at: null }));
  }

  // Inativos: sem agendamento concluído/agendado dentro dos últimos `segmentDays`.
  const cutoff = new Date(Date.now() - segmentDays * 86400000).toISOString();
  const { data: appts } = await admin
    .from('appointments')
    .select('client_id,starts_at,status')
    .eq('establishment_id', establishmentId)
    .in('status', ['completed', 'scheduled'])
    .order('starts_at', { ascending: false })
    .limit(5000);
  const recent = new Set<string>();
  const lastVisit = new Map<string, string>();
  for (const a of (appts ?? []) as Array<{ client_id: string; starts_at: string; status: string }>) {
    if (!lastVisit.has(a.client_id)) lastVisit.set(a.client_id, a.starts_at);
    if (a.starts_at >= cutoff) recent.add(a.client_id);
  }
  return base
    .filter((c) => !recent.has(c.id))
    .map((c) => ({ id: c.id, name: c.name, email: c.email as string, birthdate: c.birthdate, last_visit_at: lastVisit.get(c.id) ?? null }));
}
