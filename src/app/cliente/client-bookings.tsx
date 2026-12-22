'use client';

import Link from 'next/link';
import { useActionState, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  Crown,
  ExternalLink,
  MapPin,
  Scissors,
  UserRound,
  X,
} from 'lucide-react';
import {
  clientCancelBookingAction,
  clientConfirmBookingAction,
  clientRescheduleBookingAction,
} from './actions';
import { Notice, cn } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { SlotsList, slotKey, useSlots } from '@/components/SlotsList';
import { addDaysKey, dateKeyInTz, formatDateKey, formatDateTimeFull, formatDuration, formatTime } from '@/lib/datetime';
import { formatBRL } from '@/lib/format';
import type { MyBooking, Slot } from '@/lib/types';

function BookingCard({ booking }: { booking: MyBooking }) {
  const tz = booking.establishment.timezone;
  const [confirmState, confirmAction] = useActionState(clientConfirmBookingAction, null);
  const [cancelState, cancelAction] = useActionState(clientCancelBookingAction, null);
  const [reschedState, reschedAction] = useActionState(clientRescheduleBookingAction, null);
  const [showCancel, setShowCancel] = useState(false);
  const [showReschedule, setShowReschedule] = useState(false);
  const [date, setDate] = useState(addDaysKey(dateKeyInTz(new Date(), tz), 1));
  const [slot, setSlot] = useState<Slot | null>(null);

  useEffect(() => {
    setSlot(null);
  }, [date]);

  useEffect(() => {
    if (reschedState?.ok) {
      setShowReschedule(false);
      setSlot(null);
    }
  }, [reschedState]);

  const now = Date.now();
  const starts = new Date(booking.starts_at).getTime();
  const isFuture = starts > now;
  const isScheduled = booking.status === 'scheduled';
  const windowMs = booking.establishment.cancel_window_minutes * 60000;
  const withinWindow = now <= starts - windowMs;
  const today = dateKeyInTz(new Date(), tz);
  const maxDate = addDaysKey(today, booking.establishment.max_advance_days);

  const payload = useMemo(
    () =>
      showReschedule && isScheduled
        ? {
            establishmentId: booking.establishment.id,
            serviceId: booking.service_id,
            professionalId: booking.professional_id,
            date,
            excludeAppointmentId: booking.id,
          }
        : null,
    [showReschedule, isScheduled, booking.establishment.id, booking.service_id, booking.professional_id, booking.id, date],
  );
  const { loading, slots, error } = useSlots('/api/public/slots', payload, Boolean(payload));

  const addr = [booking.establishment.name, booking.establishment.slug];

  return (
    <article className="card overflow-hidden" data-testid={`client-booking-${booking.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/6 px-5 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-plum/8 text-plum">
            <Scissors size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-ink">{booking.service_name}</h3>
            <p className="mt-0.5 truncate text-xs text-ink/55">
              <Link href={`/e/${booking.establishment.slug}`} className="font-bold hover:underline" data-addr={addr.join('/')}>
                {booking.establishment.name}
              </Link>
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink/55">
              <span className="inline-flex items-center gap-1">
                <CalendarDays size={12} aria-hidden="true" /> {formatDateTimeFull(booking.starts_at, tz)}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock size={12} aria-hidden="true" /> {formatDuration(booking.duration_minutes)}
              </span>
              <span className="inline-flex items-center gap-1">
                <UserRound size={12} aria-hidden="true" /> {booking.professional_name}
              </span>
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span
            className={cn(
              'badge',
              booking.status === 'scheduled'
                ? 'bg-plum/10 text-plum'
                : booking.status === 'completed'
                  ? 'bg-sage/15 text-[#335647]'
                  : 'bg-ink/6 text-ink/55',
            )}
          >
            {booking.status === 'scheduled' ? 'Agendado' : booking.status === 'completed' ? 'Concluído' : booking.status === 'canceled' ? 'Cancelado' : 'Não compareceu'}
          </span>
          {booking.covered_by_club ? (
            <span className="badge bg-gold/20 text-[#7a5a14]"><Crown size={11} aria-hidden="true" /> Clube</span>
          ) : (
            <span className="text-xs font-bold text-ink/60">{formatBRL(booking.price_cents)}</span>
          )}
        </div>
      </div>

      <div className="space-y-3 px-5 py-4">
        {isScheduled && isFuture && (
          <>
            {confirmState && !confirmState.ok && <Notice error={confirmState.code} />}
            {reschedState && !reschedState.ok && <Notice error={reschedState.code} />}
            {cancelState && !cancelState.ok && <Notice error={cancelState.code} />}
            {confirmState?.ok && <Notice ok={confirmState.code} />}
            {reschedState?.ok && <Notice ok={reschedState.code} />}
            {cancelState?.ok && <Notice ok={cancelState.code} />}

            {booking.client_confirmed_at ? (
              <div className="flex items-center gap-2 rounded-xl bg-sage/10 px-4 py-3 text-sm text-ink/70">
                <CheckCircle2 size={17} className="shrink-0 text-sage" aria-hidden="true" />
                <span className="font-semibold text-ink">Presença confirmada. Até logo!</span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-mist/70 px-4 py-3">
                <p className="text-[13px] text-ink/65">Você vai comparecer? Confirme para ajudar na organização da agenda.</p>
                <form action={confirmAction}>
                  <input type="hidden" name="appointment_id" value={booking.id} />
                  <SubmitButton pendingLabel="Confirmando…" className="btn-sm" data-testid={`client-confirm-${booking.id}`}>
                    <CheckCircle2 size={14} aria-hidden="true" /> Confirmar presença
                  </SubmitButton>
                </form>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {withinWindow ? (
                <>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => {
                      setShowReschedule((v) => !v);
                      setShowCancel(false);
                    }}
                    aria-expanded={showReschedule}
                    data-testid={`client-reschedule-toggle-${booking.id}`}
                  >
                    <CalendarClock size={14} aria-hidden="true" /> {showReschedule ? 'Fechar' : 'Remarcar'}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost btn-sm text-red-700"
                    onClick={() => {
                      setShowCancel((v) => !v);
                      setShowReschedule(false);
                    }}
                    aria-expanded={showCancel}
                    data-testid={`client-cancel-toggle-${booking.id}`}
                  >
                    <X size={14} aria-hidden="true" /> Cancelar
                  </button>
                  <span className="text-xs text-ink/45">
                    Pode remarcar ou cancelar até{' '}
                    {new Intl.DateTimeFormat('pt-BR', { timeZone: tz, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(starts - windowMs))}.
                  </span>
                </>
              ) : (
                <p className="text-xs text-ink/50">O prazo para remarcar ou cancelar por aqui já passou. Fale diretamente com o estabelecimento.</p>
              )}
              <Link href={`/e/${booking.establishment.slug}`} className="btn-ghost btn-sm ml-auto">
                <MapPin size={14} aria-hidden="true" /> Página do estabelecimento <ExternalLink size={12} aria-hidden="true" />
              </Link>
            </div>

            {showCancel && withinWindow && (
              <form action={cancelAction} className="rounded-2xl border border-red-200 bg-red-50/60 p-4" data-testid={`client-cancel-form-${booking.id}`}>
                <input type="hidden" name="appointment_id" value={booking.id} />
                <label htmlFor={`reason-${booking.id}`} className="label">Motivo (opcional)</label>
                <input id={`reason-${booking.id}`} name="reason" className="input" maxLength={300} placeholder="Ex.: imprevisto" />
                <div className="mt-3 flex flex-wrap gap-2">
                  <SubmitButton pendingLabel="Cancelando…" variant="danger" size="sm" confirm="Cancelar este agendamento? O horário será liberado.">
                    Confirmar cancelamento
                  </SubmitButton>
                  <button type="button" className="btn-ghost btn-sm" onClick={() => setShowCancel(false)}>Voltar</button>
                </div>
              </form>
            )}

            {showReschedule && withinWindow && (
              <form action={reschedAction} className="rounded-2xl bg-mist/70 p-4" data-testid={`client-reschedule-form-${booking.id}`}>
                <input type="hidden" name="appointment_id" value={booking.id} />
                <input type="hidden" name="starts_at" value={slot ? new Date(slot.starts_at).toISOString() : ''} />
                <div>
                  <label htmlFor={`date-${booking.id}`} className="label">Nova data</label>
                  <input
                    id={`date-${booking.id}`}
                    type="date"
                    className="input w-auto"
                    value={date}
                    min={today}
                    max={maxDate}
                    onChange={(e) => e.target.value && setDate(e.target.value)}
                  />
                  <p className="hint">O serviço, o profissional e a duração serão mantidos.</p>
                </div>
                <div className="mt-3">
                  <SlotsList
                    loading={loading}
                    slots={slots}
                    error={error}
                    timeZone={tz}
                    selectedKey={slot ? slotKey(slot) : null}
                    onSelect={setSlot}
                    emptyLabel="Nenhum horário livre nesta data. Tente outro dia."
                  />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <SubmitButton pendingLabel="Remarcando…" size="sm" disabled={!slot} data-testid={`client-reschedule-submit-${booking.id}`}>
                    <CalendarClock size={14} aria-hidden="true" /> Confirmar novo horário
                  </SubmitButton>
                  {slot && (
                    <span className="text-xs font-semibold text-sage">
                      Novo horário: {formatDateKey(date, { weekday: 'short', day: 'numeric', month: 'short' })} às {formatTime(slot.starts_at, tz)}
                    </span>
                  )}
                </div>
              </form>
            )}
          </>
        )}

        {isScheduled && !isFuture && (
          <p className="text-xs text-ink/50">Este horário já passou. Fale com o estabelecimento se precisar de algo.</p>
        )}
        {booking.status === 'canceled' && (
          <p className="text-xs text-ink/50">Agendamento cancelado{booking.canceled_at ? ` em ${formatDateTimeFull(booking.canceled_at, tz)}` : ''}.</p>
        )}
      </div>
    </article>
  );
}

export function ClientBookings({ bookings }: { bookings: MyBooking[] }) {
  const now = Date.now();
  const upcoming = bookings
    .filter((b) => b.status === 'scheduled' && new Date(b.starts_at).getTime() > now)
    .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
  const past = bookings.filter((b) => !upcoming.includes(b));

  return (
    <div className="space-y-8" data-testid="client-bookings">
      <section>
        <h2 className="text-[15px] font-bold text-ink">Próximos horários ({upcoming.length})</h2>
        {upcoming.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-dashed border-ink/15 bg-white/60 px-5 py-7 text-sm text-ink/55">
            Você não tem agendamentos futuros. Acesse a página de um estabelecimento para marcar seu próximo horário.
          </div>
        ) : (
          <div className="mt-3 space-y-4">
            {upcoming.map((b) => (
              <BookingCard key={b.id} booking={b} />
            ))}
          </div>
        )}
      </section>

      {past.length > 0 && (
        <section>
          <h2 className="text-[15px] font-bold text-ink">Histórico ({past.length})</h2>
          <ul className="mt-3 space-y-2">
            {past.map((b) => (
              <li
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-ink/8 bg-white/70 px-4 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-bold text-ink">
                    {b.service_name} <span className="font-semibold text-ink/55">· {b.establishment.name}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-ink/50">
                    {formatDateTimeFull(b.starts_at, b.establishment.timezone)} · {b.professional_name}
                    {b.covered_by_club ? ' · Clube' : ` · ${formatBRL(b.price_cents)}`}
                  </p>
                </div>
                <span className="badge bg-ink/6 text-ink/55">
                  {b.status === 'completed' ? 'Concluído' : b.status === 'canceled' ? 'Cancelado' : b.status === 'no_show' ? 'Não compareceu' : 'Agendado'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
