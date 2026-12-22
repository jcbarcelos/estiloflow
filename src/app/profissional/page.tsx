import Link from 'next/link';
import { ArrowRight, CalendarDays, Clock, ListOrdered, Plus, UserRound } from 'lucide-react';
import { PageHeader, Stat, EmptyState, Notice } from '@/components/ui';
import { AppointmentCard, type AppointmentCardData } from '@/components/agenda/AppointmentCard';
import { requireProfessionalPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { addDaysKey, dayRangeUtc, formatDateKey, formatDateShort, formatTime, todayKey } from '@/lib/datetime';

export const metadata = { title: 'Modo profissional' };

export default async function ProfHome({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const { estId, professionalId, membership } = await requireProfessionalPage();
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: est }, { data: prof }] = await Promise.all([
    supabase.from('establishments').select('name,timezone,max_advance_days').eq('id', estId).single(),
    supabase.from('professionals').select('first_name').eq('id', professionalId).single(),
  ]);
  const tz: string = est?.timezone ?? 'America/Sao_Paulo';
  const today = todayKey(tz);
  const maxDate = addDaysKey(today, est?.max_advance_days ?? 60);
  const { startIso, endIso } = dayRangeUtc(today, tz);
  const weekEnd = dayRangeUtc(addDaysKey(today, 6), tz).endIso;

  const [todayRes, upcomingRes, queueRes] = await Promise.all([
    supabase
      .from('appointments')
      .select(
        'id,service_id,professional_id,starts_at,ends_at,status,service_name,price_cents,covered_by_club,source,notes,client_confirmed_at,reschedule_count,clients(name,phone,email),professionals(first_name,last_name)',
      )
      .eq('establishment_id', estId)
      .eq('professional_id', professionalId)
      .gte('starts_at', startIso)
      .lt('starts_at', endIso)
      .order('starts_at'),
    supabase
      .from('appointments')
      .select('id,starts_at,status,service_name,clients(name)')
      .eq('establishment_id', estId)
      .eq('professional_id', professionalId)
      .eq('status', 'scheduled')
      .gte('starts_at', endIso)
      .lt('starts_at', weekEnd)
      .order('starts_at')
      .limit(8),
    supabase.from('queue_entries').select('id', { count: 'exact', head: true }).eq('establishment_id', estId).in('status', ['waiting', 'in_service']),
  ]);

  const appts = (todayRes.data ?? []) as unknown as AppointmentCardData[];
  const upcoming = (upcomingRes.data ?? []) as unknown as Array<{
    id: string;
    starts_at: string;
    status: string;
    service_name: string;
    clients: { name: string } | null;
  }>;
  const scheduled = appts.filter((a) => a.status === 'scheduled');
  const completed = appts.filter((a) => a.status === 'completed');
  const next = scheduled.find((a) => new Date(a.starts_at).getTime() >= Date.now() - 5 * 60000);

  return (
    <div data-testid="pro-home">
      <PageHeader
        eyebrow={formatDateKey(today, { weekday: 'long', day: 'numeric', month: 'long' })}
        title={`Olá, ${prof?.first_name ?? 'profissional'}!`}
        subtitle="Este é o seu modo profissional: acompanhe seus atendimentos do dia, organize a fila e mantenha seu perfil em dia."
        actions={
          <>
            <Link href="/profissional/agenda?novo=1" className="btn-primary">
              <Plus size={16} aria-hidden="true" /> Nova marcação
            </Link>
            <Link href="/profissional/perfil" className="btn-secondary">
              <UserRound size={16} aria-hidden="true" /> Meu perfil
            </Link>
          </>
        }
      />

      {sp.ok && <Notice ok={sp.ok === 'convite-aceito' ? 'convite-aceito' : sp.ok} className="mb-5" />}
      {membership.access.phase === 'grace' && (
        <div className="mb-5 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-sm text-amber-900">
          O estabelecimento está com a assinatura vencida. Avise o proprietário para regularizar e evitar o bloqueio.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Meus agendamentos hoje" value={scheduled.length} hint={`${completed.length} concluído(s) · ${appts.length} no total`} tone="plum" />
        <Stat
          label="Próximo atendimento"
          value={next ? formatTime(next.starts_at, tz) : '—'}
          hint={next ? `${(Array.isArray(next.clients) ? next.clients[0]?.name : next.clients?.name) ?? 'Cliente'} · ${next.service_name}` : 'Nenhum horário pendente hoje'}
          tone="copper"
        />
        <Stat label="Próximos 7 dias" value={upcoming.filter((u) => u.status === 'scheduled').length} hint="Agendamentos confirmados" />
        <Stat label="Fila do estabelecimento" value={queueRes.count ?? 0} hint="Aguardando ou em atendimento" tone="sage" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-ink">Meus atendimentos de hoje</h2>
            <Link href="/profissional/agenda" className="btn-secondary btn-sm">
              Ver minha agenda <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
          {appts.length === 0 ? (
            <EmptyState
              title="Nenhum atendimento hoje"
              description="Quando um cliente agendar com você pela página pública ou pelo painel, o atendimento aparece aqui."
              action={
                <Link href="/profissional/agenda?novo=1" className="btn-primary btn-sm">
                  <Plus size={14} aria-hidden="true" /> Criar marcação
                </Link>
              }
            />
          ) : (
            <div className="space-y-3">
              {appts.map((a) => (
                <AppointmentCard key={a.id} appt={a} timeZone={tz} today={today} maxDate={maxDate} allowEdit={membership.access.allowed} showProfessional={false} />
              ))}
            </div>
          )}
        </section>

        <div className="space-y-6">
          <section className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b border-ink/6 px-5 py-4">
              <CalendarDays size={16} className="text-plum" aria-hidden="true" />
              <h2 className="text-[15px] font-bold text-ink">Próximos dias</h2>
            </div>
            <div className="p-5">
              {upcoming.length === 0 ? (
                <p className="text-sm text-ink/50">Nenhum agendamento nos próximos 7 dias.</p>
              ) : (
                <ul className="space-y-3">
                  {upcoming.map((u) => (
                    <li key={u.id} className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">{u.clients?.name ?? 'Cliente'}</p>
                        <p className="truncate text-xs text-ink/50">{u.service_name}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-xs font-extrabold text-ink">{formatDateShort(u.starts_at.slice(0, 10))}</p>
                        <p className="text-xs text-ink/50">{formatTime(u.starts_at, tz)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="card p-5">
            <div className="flex items-center gap-2">
              <ListOrdered size={16} className="text-plum" aria-hidden="true" />
              <h2 className="text-[15px] font-bold text-ink">Fila de espera</h2>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-ink/55">
              Veja quem chegou sem hora marcada, chame o próximo e registre atendimentos em andamento.
            </p>
            <Link href="/profissional/fila" className="btn-secondary btn-sm mt-4">
              Abrir fila <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </section>

          <p className="flex items-start gap-1.5 px-1 text-xs leading-relaxed text-ink/45">
            <Clock size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
            Você só vê e altera a sua própria agenda. Outros compromissos do estabelecimento não aparecem aqui.
          </p>
        </div>
      </div>
    </div>
  );
}
