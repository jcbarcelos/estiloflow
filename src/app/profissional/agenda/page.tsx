import Link from 'next/link';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { PageHeader, EmptyState, Badge } from '@/components/ui';
import { AppointmentCard, type AppointmentCardData } from '@/components/agenda/AppointmentCard';
import { NewAppointmentForm } from '@/components/agenda/NewAppointmentForm';
import { requireProfessionalPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { addDaysKey, dayRangeUtc, formatDateKeyLong, todayKey, validateDateKey } from '@/lib/datetime';
import { fullName } from '@/lib/format';

export const metadata = { title: 'Minha agenda' };

export default async function ProAgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; novo?: string }>;
}) {
  const { estId, professionalId, membership } = await requireProfessionalPage();
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: est }, { data: prof }] = await Promise.all([
    supabase.from('establishments').select('timezone,max_advance_days').eq('id', estId).single(),
    supabase.from('professionals').select('id,first_name,last_name').eq('id', professionalId).single(),
  ]);
  const tz: string = est?.timezone ?? 'America/Sao_Paulo';
  const today = todayKey(tz);
  const date = validateDateKey(sp.date);
  const maxDate = addDaysKey(today, est?.max_advance_days ?? 60);
  const { startIso, endIso } = dayRangeUtc(date, tz);
  const allowEdit = membership.access.allowed;

  const [apptsRes, profServicesRes, servicesRes, clientsRes, holidayRes] = await Promise.all([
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
    supabase.from('professional_services').select('service_id').eq('professional_id', professionalId),
    supabase.from('services').select('id,name,duration_minutes,price_cents').eq('establishment_id', estId).eq('active', true).order('sort_order').order('name'),
    supabase.from('clients').select('id,name,phone,email').eq('establishment_id', estId).order('name').limit(2000),
    supabase.from('holidays').select('name').eq('establishment_id', estId).eq('date', date).maybeSingle(),
  ]);

  const enabledIds = new Set(((profServicesRes.data ?? []) as { service_id: string }[]).map((r) => r.service_id));
  const services = ((servicesRes.data ?? []) as { id: string; name: string; duration_minutes: number; price_cents: number }[]).filter((s) => enabledIds.has(s.id));
  const clients = (clientsRes.data ?? []) as { id: string; name: string; phone: string | null; email: string | null }[];
  const appts = (apptsRes.data ?? []) as unknown as AppointmentCardData[];
  const profName = prof ? fullName(prof.first_name, prof.last_name) : 'Profissional';
  const showNew = sp.novo === '1';
  const scheduled = appts.filter((a) => a.status === 'scheduled');
  const completed = appts.filter((a) => a.status === 'completed');

  function dayHref(newDate: string, novo = '') {
    const p = new URLSearchParams();
    p.set('date', newDate);
    if (novo) p.set('novo', '1');
    return `/profissional/agenda?${p.toString()}`;
  }

  return (
    <div data-testid="pro-agenda">
      <PageHeader
        eyebrow="Modo profissional"
        title="Minha agenda"
        subtitle="Somente os seus atendimentos aparecem aqui. Você pode criar marcações, concluir, remarcar ou cancelar os seus próprios agendamentos."
        actions={
          <Link href={dayHref(date, showNew ? '' : '1')} className={showNew ? 'btn-secondary' : 'btn-primary'}>
            {showNew ? 'Fechar formulário' : (<><Plus size={16} aria-hidden="true" /> Nova marcação</>)}
          </Link>
        }
      />

      {showNew && (
        <section className="mb-6 card p-5 sm:p-6" data-testid="new-appointment-panel">
          <h2 className="mb-1 text-[15px] font-bold text-ink">Nova marcação para {profName}</h2>
          <p className="mb-4 text-[13px] text-ink/55">A marcação entra direto na sua agenda e respeita seus turnos e os horários do estabelecimento.</p>
          <NewAppointmentForm
            services={services}
            professionals={[{ id: professionalId, name: profName }]}
            clients={clients}
            timeZone={tz}
            today={today}
            maxDate={maxDate}
            fixedProfessionalId={professionalId}
            defaultDate={date}
            disabled={!allowEdit}
          />
        </section>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={dayHref(addDaysKey(date, -1))} className="btn-secondary px-3" aria-label="Dia anterior">
          <ChevronLeft size={17} aria-hidden="true" />
        </Link>
        <div className="rounded-xl border border-ink/10 bg-white px-4 py-2.5 text-sm font-bold capitalize text-ink">
          {formatDateKeyLong(date)}
        </div>
        <Link href={dayHref(addDaysKey(date, 1))} className="btn-secondary px-3" aria-label="Próximo dia">
          <ChevronRight size={17} aria-hidden="true" />
        </Link>
        <Link href={dayHref(today, showNew ? '1' : '')} className="btn-ghost text-xs">Hoje</Link>
        <form action="/profissional/agenda" method="get" className="flex items-center gap-1.5">
          {showNew && <input type="hidden" name="novo" value="1" />}
          <input type="date" name="date" defaultValue={date} aria-label="Escolher data" className="input w-auto py-2 text-xs" />
          <button type="submit" className="btn-secondary btn-sm">Ir</button>
        </form>
      </div>

      {holidayRes.data && (
        <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-sm text-amber-900">
          <strong>Feriado nesta data:</strong> {holidayRes.data.name || 'feriado'} — não há atendimento.
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Badge tone="plum">{scheduled.length} agendado(s)</Badge>
        <Badge tone="sage">{completed.length} concluído(s)</Badge>
      </div>

      {appts.length === 0 ? (
        <EmptyState
          title={holidayRes.data ? 'Fechado por feriado' : 'Nenhum atendimento seu neste dia'}
          description={holidayRes.data ? 'Escolha outra data.' : 'Quando alguém agendar com você, o atendimento aparece aqui.'}
        />
      ) : (
        <div className="space-y-3">
          {appts.map((a) => (
            <AppointmentCard key={a.id} appt={a} timeZone={tz} today={today} maxDate={maxDate} allowEdit={allowEdit} showProfessional={false} />
          ))}
        </div>
      )}

      {services.length === 0 && (
        <p className="mt-5 rounded-xl bg-mist px-4 py-3 text-sm text-ink/60">
          Você ainda não tem serviços habilitados. Peça ao proprietário para habilitar seus serviços em Equipe para poder criar marcações.
        </p>
      )}
    </div>
  );
}
