import Link from 'next/link';
import { ArrowRight, Cake, Mail, MapPin, Phone, Plus, Search, UserPlus, Users } from 'lucide-react';
import { SubmitButton } from '@/components/SubmitButton';
import { EmptyState, Notice, PageHeader, SectionCard, cn } from '@/components/ui';
import { noticeParams } from '@/lib/errors';
import { formatDateKey, formatDateTime } from '@/lib/datetime';
import { maskPhoneInput } from '@/lib/format';
import { requireOwnerPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { createClientAction } from './actions';

export const metadata = { title: 'Clientes' };

interface ClientRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  birthdate: string | null;
  accepts_marketing: boolean;
  created_at: string;
  notes: string;
  tags: string[];
}

function sanitizeSearch(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9À-ÿ\s@._-]/g, '').trim().slice(0, 60);
}

export default async function ClientesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { estId } = await requireOwnerPage();
  const sp = await searchParams;
  const { error, ok } = noticeParams(sp);
  const q = typeof sp.q === 'string' ? sanitizeSearch(sp.q) : '';
  const supabase = await createClient();

  const { data: estData } = await supabase.from('establishments').select('timezone').eq('id', estId).single();
  const tz: string = (estData?.timezone as string | undefined) ?? 'America/Sao_Paulo';

  let query = supabase
    .from('clients')
    .select('id,name,phone,email,birthdate,accepts_marketing,created_at,notes,tags')
    .eq('establishment_id', estId)
    .order('name')
    .limit(300);
  if (q) {
    const like = `%${q}%`;
    query = query.or(`name.ilike.${like},email.ilike.${like},phone.ilike.${like}`);
  }

  const [{ data: clientsData, error: queryError }, { count: totalCount }, { data: apptData }] = await Promise.all([
    query,
    supabase.from('clients').select('id', { count: 'exact', head: true }).eq('establishment_id', estId),
    supabase
      .from('appointments')
      .select('client_id,starts_at,status')
      .eq('establishment_id', estId)
      .order('starts_at', { ascending: false })
      .limit(800),
  ]);

  const clients = (clientsData ?? []) as ClientRow[];
  const lastVisit = new Map<string, string>();
  const apptCount = new Map<string, number>();
  for (const a of (apptData ?? []) as Array<{ client_id: string; starts_at: string; status: string }>) {
    apptCount.set(a.client_id, (apptCount.get(a.client_id) ?? 0) + 1);
    if (a.status === 'completed' && !lastVisit.has(a.client_id)) lastVisit.set(a.client_id, a.starts_at);
  }

  return (
    <div data-testid="clientes-page">
      <PageHeader
        eyebrow="Relacionamento"
        title="Clientes"
        subtitle="Todos os clientes que agendaram ou foram cadastrados no estabelecimento ficam aqui, com histórico, aniversário e preferências. O histórico é preservado mesmo quando o cliente agenda sem criar conta."
      />

      <Notice error={error ?? (queryError ? 'DADOS_INVALIDOS' : null)} ok={ok} className="mb-5" />

      <div className="grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
        <SectionCard title="Cadastrar cliente" description="Use para clientes que chegam pelo balcão, telefone ou WhatsApp.">
          <form action={createClientAction} className="space-y-4" data-testid="client-create-form">
            <div>
              <label htmlFor="cl-name" className="label">Nome completo *</label>
              <input id="cl-name" name="name" className="input" required minLength={2} maxLength={120} placeholder="Ex.: Ana Ribeiro" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="cl-phone" className="label">WhatsApp / telefone</label>
                <input id="cl-phone" name="phone" type="tel" inputMode="tel" className="input" placeholder="(11) 98765-4321" />
              </div>
              <div>
                <label htmlFor="cl-birth" className="label">Data de nascimento</label>
                <input id="cl-birth" name="birthdate" type="date" className="input" />
              </div>
            </div>
            <div>
              <label htmlFor="cl-email" className="label">E-mail</label>
              <input id="cl-email" name="email" type="email" className="input" placeholder="cliente@email.com" />
              <p className="hint">Informe telefone ou e-mail (pelo menos um).</p>
            </div>
            <div>
              <label htmlFor="cl-tags" className="label">Etiquetas (separadas por vírgula)</label>
              <input id="cl-tags" name="tags" className="input" maxLength={200} placeholder="Ex.: vip, cabelo longo" />
            </div>
            <div>
              <label htmlFor="cl-notes" className="label">Observações</label>
              <textarea id="cl-notes" name="notes" rows={2} className="input resize-none" maxLength={1000} placeholder="Preferências, alergias, histórico…" />
            </div>
            <label className="flex items-start gap-2 text-sm text-ink/70">
              <input type="checkbox" name="accepts_marketing" defaultChecked className="mt-0.5 h-4 w-4 accent-[var(--color-plum)]" />
              <span>
                Aceita receber comunicações e promoções por e-mail
                <span className="block text-xs text-ink/45">Clientes sem aceite não recebem campanhas de CRM.</span>
              </span>
            </label>
            <SubmitButton pendingLabel="Cadastrando…" data-testid="client-create-submit">
              <UserPlus size={16} aria-hidden="true" /> Cadastrar cliente
            </SubmitButton>
          </form>
        </SectionCard>

        <section className="space-y-4">
          <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-[15px] font-bold text-ink">
                {q ? 'Resultados da busca' : 'Todos os clientes'}{' '}
                <span className="font-normal text-ink/45">({q ? clients.length : (totalCount ?? clients.length)})</span>
              </h2>
              {q && <p className="text-xs text-ink/50">Busca por “{q}”</p>}
            </div>
            <form method="get" className="flex items-center gap-2" data-testid="client-search-form">
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/35" aria-hidden="true" />
                <input
                  name="q"
                  defaultValue={q}
                  className="input h-[38px] w-full min-w-[190px] pl-8 text-sm"
                  placeholder="Nome, e-mail ou telefone"
                  aria-label="Buscar clientes"
                />
              </div>
              <button type="submit" className="btn-secondary btn-sm h-[38px]">Buscar</button>
              {q && (
                <Link href="/painel/clientes" className="btn-ghost btn-sm h-[38px]">Limpar</Link>
              )}
            </form>
          </div>

          {clients.length === 0 ? (
            <EmptyState
              title={q ? 'Nenhum cliente encontrado' : 'Nenhum cliente cadastrado ainda'}
              description={
                q
                  ? 'Tente buscar por outro nome, e-mail ou telefone.'
                  : 'Os clientes aparecem aqui automaticamente quando agendam pela página pública ou são cadastrados manualmente.'
              }
            />
          ) : (
            <ul className="space-y-2.5" data-testid="clients-list">
              {clients.map((c) => {
                const last = lastVisit.get(c.id);
                const count = apptCount.get(c.id) ?? 0;
                return (
                  <li key={c.id} className="card p-4" data-testid={`client-item-${c.id}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-plum/10 text-sm font-extrabold uppercase text-plum">
                          {c.name.trim().slice(0, 2)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-sm font-extrabold text-ink">{c.name}</h3>
                            {c.tags.slice(0, 2).map((t) => (
                              <span key={t} className="badge bg-mist text-ink/60">{t}</span>
                            ))}
                            {!c.accepts_marketing && <span className="badge bg-ink/6 text-ink/50">Sem marketing</span>}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink/55">
                            {c.phone && (
                              <span className="inline-flex items-center gap-1">
                                <Phone size={12} aria-hidden="true" /> {c.phone}
                              </span>
                            )}
                            {c.email && (
                              <span className="inline-flex items-center gap-1 truncate">
                                <Mail size={12} aria-hidden="true" /> {c.email}
                              </span>
                            )}
                            {c.birthdate && (
                              <span className="inline-flex items-center gap-1">
                                <Cake size={12} aria-hidden="true" /> {formatDateKey(c.birthdate, { day: '2-digit', month: '2-digit' })}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[11px] text-ink/45">
                            {count} agendamento(s)
                            {last ? ` · última visita em ${formatDateTime(last, tz).replace(',', '')}` : ' · sem atendimentos concluídos'}
                          </p>
                        </div>
                      </div>
                      <Link href={`/painel/clientes/${c.id}`} className="btn-secondary btn-sm shrink-0">
                        Ver ficha <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {!q && (totalCount ?? 0) > clients.length && (
            <p className="text-center text-xs text-ink/45">
              Mostrando os primeiros {clients.length} clientes em ordem alfabética. Use a busca para encontrar alguém específico.
            </p>
          )}
          <p className="flex items-start gap-2 rounded-xl bg-mist px-4 py-3 text-xs leading-relaxed text-ink/55">
            <Users size={15} className="mt-0.5 shrink-0 text-plum" aria-hidden="true" />
            <span>
              Precisa saber quem está sumido ou faz aniversário neste mês? Use o <strong>CRM</strong> (plano Premium) para ver os
              segmentos e enviar campanhas por e-mail.
            </span>
          </p>
        </section>
      </div>
    </div>
  );
}
