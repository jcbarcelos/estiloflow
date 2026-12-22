import Link from 'next/link';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Users } from 'lucide-react';
import { PageHeader, EmptyState, Badge, cn } from '@/components/ui';
import { AppointmentCard, type AppointmentCardData } from '@/components/agenda/AppointmentCard';
import { NewAppointmentForm } from '@/components/agenda/NewAppointmentForm';
import { requireOwnerPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import {
  addDaysKey,
  dayRangeUtc,
  formatDateKeyLong,
  formatDuration,
  todayKey,
  validateDateKey,
} from '@/lib/datetime';
import { fullName } from '@/lib/format';

export const metadata = { title: 'Agenda' };

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; prof?: string; novo?: string }>;
}) {
  const { estId, membership } = await requireOwnerPage();
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: est } = await supabase.from('establishments').select('timezone,max_advance_days').eq('id', estId).single();
  const tz: string = est?.timezone ?? 'America/Sao_Paulo';
  const today = todayKey(tz);
  const date = validateDateKey(sp.date);
  const maxDate = addDaysKey(today, est?.max_advance_days ?? 60);
  const { startIso, endIso } = dayRangeUtc(date, tz);
  const allowEdit = membership.access.allowed;

  const [profsRes, servicesRes, clientsRes, holidayRes] = await Promise.all([
    supabase.from('professionals').select('id,first_name,last_name').eq('establishment_id', estId).eq('active', true).order('sort_order').order('first_name'),
    supabase.from('services').select('id,name,duration_minutes,price_cents').eq('establishment_id', estId).eq('active', true).order('sort_order').order('name'),
    supabase.from('clients').select('id,name,phone,email').eq('establishment_id', estId).order('name').limit(2000),
    supabase.from('holidays').select('name').eq('establishment_id', estId).eq('date', date).maybeSingle(),
  ]);

  const profs = (profsRes.data ?? []) as { id: string; first_name: string; last_name: string }[];
  const services = (servicesRes.data ?? []) as { id: string; name: string; duration_minutes: number; price_cents: number }[];
  const clients = (clientsRes.data ?? []) as { id: string; name: string; phone: string | null; email: string | null }[];

  const profFilter = sp.prof && profs.some((p) => p.id === sp.prof) ? sp.prof : '';
  let apptQuery = supabase
    .from('appointments')
    .select(
      'id,service_id,professional_id,starts_at,ends_at,status,service_name,price_cents,covered_by_club,source,notes,client_confirmed_at,reschedule_count,clients(name,phone,email),professionals(first_name,last_name)',
    )
    .eq('establishment_id', estId)
    .gte('starts_at', startIso)
    .lt('starts_at', endIso)
    .order('starts_at');
  if (profFilter) apptQuery = apptQuery.eq('professional_id', profFilter);
  const { data: apptsData } = await apptQuery;
  const appts = (apptsData ?? []) as unknown as AppointmentCardData[];

  const scheduled = appts.filter((a) => a.status === 'scheduled');
  const completed = appts.filter((a) => a.status === 'completed');
  const canceled = appts.filter((a) => a.status === 'canceled');
  const noShow = appts.filter((a) => a.status === 'no_show');
  const showNew = sp.novo === '1';

  function dayHref(newDate: string, prof = profFilter, novo = '') {
    const p = new URLSearchParams();
    p.set('date', newDate);
    if (prof) p.set('prof', prof);
    if (novo) p.set('novo', novo);
    return `/painel/agenda?${p.toString()}`;
  }

  return (
    <div data-testid="agenda-page">
      <PageHeader
        eyebrow="Agenda"
        title="Agenda do estabelecimento"
        subtitle="Veja todos os agendamentos do dia, confirme presenças, conclua atendimentos, remarque ou cancele. Os horários respeitam funcionamento, turnos, pausas, feriados e bloqueios."
        actions={
          <Link href={dayHref(date, profFilter, showNew ? '' : '1')} className={showNew ? 'btn-secondary' : 'btn-primary'}>
            {showNew ? 'Fechar formulário' : (<><Plus size={16} aria-hidden="true" /> Novo agendamento</>)}
          </Link>
        }
      />

      {showNew && (
        <section className="mb-6 card p-5 sm:p-6" data-testid="new-appointment-panel">
          <h2 className="mb-1 text-[15px] font-bold text-ink">Novo agendamento</h2>
          <p className="mb-4 text-[13px] text-ink/55">Escolha serviço, data e horário livre. Clientes novos ficam salvos automaticamente no seu cadastro.</p>
          <NewAppointmentForm
            services={services}
            professionals={profs.map((p) => ({ id: p.id, name: fullName(p.first_name, p.last_name) }))}
            clients={clients}
            timeZone={tz}
            today={today}
            maxDate={maxDate}
            defaultDate={date}
            disabled={!allowEdit}
          />
        </section>
      )}

      {/* Navegação de data e filtro */}
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={dayHref(addDaysKey(date, -1))} className="btn-secondary px-3" aria-label="Dia anterior">
            <ChevronLeft size={17} aria-hidden="true" />
          </Link>
          <div className="rounded-xl border border-ink/10 bg-white px-4 py-2.5 text-sm font-bold capitalize text-ink">
            {formatDateKeyLong(date)}
          </div>
          <Link href={dayHref(addDaysKey(date, 1))} className="btn-secondary px-3" aria-label="Próximo dia">
            <ChevronRight size={17} aria-hidden="true" />
          </Link>
          <Link href={dayHref(today, profFilter, showNew ? '1' : '')} className="btn-ghost text-xs">Hoje</Link>
          <form action="/painel/agenda" method="get" className="flex items-center gap-1.5">
            {profFilter && <input type="hidden" name="prof" value={profFilter} />}
            {showNew && <input type="hidden" name="novo" value="1" />}
            <input type="date" name="date" defaultValue={date} aria-label="Escolher data" className="input w-auto py-2 text-xs" />
            <button type="submit" className="btn-secondary btn-sm">Ir</button>
          </form>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href={dayHref(date, '', showNew ? '1' : '')}
            className={cn('rounded-full px-3 py-1.5 text-xs font-bold transition', !profFilter ? 'bg-plum text-white' : 'bg-white text-ink/60 hover:text-ink')}
          >
            Todos
          </Link>
          {profs.map((p) => (
            <Link
              key={p.id}
              href={dayHref(date, p.id, showNew ? '1' : '')}
              className={cn('rounded-full px-3 py-1.5 text-xs font-bold transition', profFilter === p.id ? 'bg-plum text-white' : 'bg-white text-ink/60 hover:text-ink')}
            >
              {fullName(p.first_name, p.last_name)}
            </Link>
          ))}
        </div>
      </div>

      {holidayRes.data && (
        <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-sm text-amber-900">
          <strong>Feriado nesta data:</strong> {holidayRes.data.name || 'feriado'} — o estabelecimento não aceita agendamentos.
        </div>
      )}

      {/* Resumo do dia */}
      <div className="mb-5 flex flex-wrap items-center gap-2 text-xs">
        <Badge tone="plum">{scheduled.length} agendado(s)</Badge>
        <Badge tone="sage">{completed.length} concluído(s)</Badge>
        <Badge tone="amber">{noShow.length} ausência(s)</Badge>
        <Badge tone="neutral">{canceled.length} cancelado(s)</Badge>
        {profFilter && (
          <span className="ml-1 inline-flex items-center gap-1 text-ink/50">
            <Users size={13} aria-hidden="true" /> Filtrando por {fullName(profs.find((p) => p.id === profFilter)?.first_name ?? '', profs.find((p) => p.id === profFilter)?.last_name ?? '')}
          </span>
        )}
      </div>

      {appts.length === 0 ? (
        <EmptyState
          title={holidayRes.data ? 'Fechado por feriado' : 'Nenhum agendamento neste dia'}
          description={
            holidayRes.data
              ? 'Escolha outra data para ver ou criar agendamentos.'
              : 'Compartilhe sua página pública para receber agendamentos ou crie uma marcação manual.'
          }
          action={
            allowEdit && !showNew ? (
              <Link href={dayHref(date, profFilter, '1')} className="btn-primary btn-sm">
                <Plus size={14} aria-hidden="true" /> Novo agendamento
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {appts.map((appt) => (
            <AppointmentCard
              key={appt.id}
              appt={appt}
              timeZone={tz}
              today={today}
              maxDate={maxDate}
              allowEdit={allowEdit}
              showProfessional={!profFilter}
            />
          ))}
        </div>
      )}

      {services.length > 0 && (
        <p className="mt-6 flex items-center gap-1.5 text-xs text-ink/45">
          <CalendarDays size={13} aria-hidden="true" />
          Serviço mais longo cadastrado: {formatDuration(Math.max(...services.map((s) => s.duration_minutes)))}. Os horários
          livres consideram a duração de cada serviço.
        </p>
      )}
    </div>
  );
}
