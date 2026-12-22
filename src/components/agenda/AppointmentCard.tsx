import { CheckCircle2, Crown, MessageSquareText, Phone } from 'lucide-react';
import { Badge } from '@/components/ui';
import { StatusBadge, SourceBadge } from '@/components/AppointmentBits';
import { AppointmentRowActions } from './AppointmentRowActions';
import { formatTime } from '@/lib/datetime';
import { formatBRL, fullName } from '@/lib/format';
import { formatPhone } from '@/lib/validation';

export interface AppointmentCardData {
  id: string;
  service_id: string;
  professional_id: string;
  starts_at: string;
  ends_at: string;
  status: string;
  service_name: string;
  price_cents: number;
  covered_by_club: boolean;
  source: string;
  notes: string;
  client_confirmed_at: string | null;
  reschedule_count?: number;
  clients: { name: string | null; phone?: string | null; email?: string | null } | { name: string | null; phone?: string | null; email?: string | null }[] | null;
  professionals: { first_name: string; last_name: string } | { first_name: string; last_name: string }[] | null;
}

function one<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export function AppointmentCard({
  appt,
  timeZone,
  today,
  maxDate,
  allowEdit = true,
  showActions = true,
  showProfessional = true,
}: {
  appt: AppointmentCardData;
  timeZone: string;
  today: string;
  maxDate: string;
  allowEdit?: boolean;
  showActions?: boolean;
  showProfessional?: boolean;
}) {
  const client = one(appt.clients);
  const prof = one(appt.professionals);
  const canceled = appt.status === 'canceled';

  return (
    <article
      data-testid={`appointment-${appt.id}`}
      className={`rounded-2xl border bg-white p-4 shadow-soft transition ${canceled ? 'border-ink/6 opacity-70' : 'border-ink/8'}`}
    >
      <div className="flex flex-wrap items-start gap-4">
        <div className="w-[74px] shrink-0">
          <p className="font-display text-[22px] font-semibold leading-none tracking-tight text-ink">{formatTime(appt.starts_at, timeZone)}</p>
          <p className="mt-1 text-xs font-semibold text-ink/40">até {formatTime(appt.ends_at, timeZone)}</p>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className={`text-[15px] font-extrabold text-ink ${canceled ? 'line-through decoration-ink/25' : ''}`}>
              {client?.name ?? 'Cliente'}
            </h3>
            <StatusBadge status={appt.status} />
            <SourceBadge source={appt.source} />
            {appt.covered_by_club && (
              <Badge tone="gold">
                <Crown size={11} aria-hidden="true" /> Clube
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-ink/60">
            {appt.service_name}
            {showProfessional && prof ? <> · {fullName(prof.first_name, prof.last_name)}</> : null}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink/55">
            <span className="font-bold text-ink/75">{appt.covered_by_club ? 'Incluído no clube' : formatBRL(appt.price_cents)}</span>
            {client?.phone && (
              <span className="inline-flex items-center gap-1">
                <Phone size={12} aria-hidden="true" /> {formatPhone(client.phone)}
              </span>
            )}
            {client?.email && <span className="truncate">{client.email}</span>}
            {appt.client_confirmed_at && appt.status === 'scheduled' && (
              <span className="inline-flex items-center gap-1 font-semibold text-sage">
                <CheckCircle2 size={13} aria-hidden="true" /> Presença confirmada pelo cliente
              </span>
            )}
            {appt.reschedule_count ? <span>Remarcado {appt.reschedule_count}x</span> : null}
          </div>
          {appt.notes && (
            <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-mist px-3 py-2 text-xs leading-relaxed text-ink/60">
              <MessageSquareText size={13} className="mt-0.5 shrink-0" aria-hidden="true" /> {appt.notes}
            </p>
          )}
        </div>
      </div>
      {showActions && appt.status === 'scheduled' && (
        <AppointmentRowActions
          appointmentId={appt.id}
          status={appt.status}
          serviceId={appt.service_id}
          professionalId={appt.professional_id}
          timeZone={timeZone}
          today={today}
          maxDate={maxDate}
          currentDateKey={today}
          allowEdit={allowEdit && !canceled}
        />
      )}
    </article>
  );
}
