'use client';

import { useActionState, useEffect, useMemo, useState } from 'react';
import { CalendarClock, CalendarX2, CheckCircle2, Clock, Loader2, X } from 'lucide-react';
import { cancelBookingAction, confirmBookingAction, rescheduleBookingAction } from '@/app/agendamento/[token]/actions';
import { SlotsList, slotKey, useSlots } from '@/components/SlotsList';
import { Notice, cn } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { addDaysKey, dateKeyInTz, formatDateTimeFull, formatTime } from '@/lib/datetime';
import type { BookingView, Slot } from '@/lib/types';

export function BookingManage({ booking, token }: { booking: BookingView; token: string }) {
  const tz = booking.establishment.timezone;
  const [confirmState, confirmAction] = useActionState(confirmBookingAction, null);
  const [cancelState, cancelAction] = useActionState(cancelBookingAction, null);
  const [reschedState, reschedAction] = useActionState(rescheduleBookingAction, null);

  const [showCancel, setShowCancel] = useState(false);
  const [showReschedule, setShowReschedule] = useState(false);
  const [date, setDate] = useState(dateKeyInTz(booking.starts_at, tz));
  const [slot, setSlot] = useState<Slot | null>(null);

  // Guarda o token no cookie deste navegador para facilitar "Meus agendamentos".
  useEffect(() => {
    fetch('/api/public/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    }).catch(() => {});
  }, [token]);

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
  const isScheduled = booking.status === 'scheduled';
  const starts = new Date(booking.starts_at).getTime();
  const windowMs = booking.establishment.cancel_window_minutes * 60000;
  const withinWindow = now <= starts - windowMs;
  const isFuture = starts > now;

  const today = dateKeyInTz(new Date(), tz);
  const maxDate = addDaysKey(today, booking.establishment.max_advance_days);

  const payload = useMemo(
    () => (showReschedule && isScheduled ? { date, serviceId: booking.service_id, excludeToken: token } : null),
    [showReschedule, isScheduled, date, booking.service_id, token],
  );
  const { loading, slots, error } = useSlots('/api/public/slots', payload, Boolean(payload));

  return (
    <div className="space-y-4" data-testid="booking-manage">
      {/* Confirmar presença */}
      {isScheduled && isFuture && (
        <div className="rounded-2xl border border-ink/8 bg-white p-5 shadow-soft">
          {confirmState && !confirmState.ok && <Notice error={confirmState.code} className="mb-3" />}
          {confirmState?.ok && <Notice ok={confirmState.code} className="mb-3" />}
          {booking.client_confirmed_at ? (
            <div className="flex items-start gap-2.5 rounded-xl bg-sage/10 px-4 py-3 text-sm text-ink/70">
              <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-sage" aria-hidden="true" />
              <div>
                <p className="font-bold text-ink">Presença confirmada!</p>
                <p className="mt-0.5 text-[13px]">O estabelecimento já sabe que você vem. Até logo!</p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[15px] font-bold text-ink">Você vai comparecer?</h2>
                <p className="mt-0.5 text-[13px] leading-relaxed text-ink/55">
                  Confirme sua presença para ajudar o estabelecimento a organizar a agenda.
                </p>
              </div>
              <form action={confirmAction} className="shrink-0">
                <input type="hidden" name="token" value={token} />
                <SubmitButton pendingLabel="Confirmando…" className="w-full px-5 sm:w-auto" data-testid="confirm-booking">
                  <CheckCircle2 size={16} aria-hidden="true" /> Confirmar presença
                </SubmitButton>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Remarcar / cancelar */}
      {isScheduled && isFuture && (
        <div className="rounded-2xl border border-ink/8 bg-white p-5 shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-bold text-ink">Precisa mudar de planos?</h2>
              <p className="mt-0.5 text-[13px] text-ink/55">
                {withinWindow ? (
                  <>
                    Você pode remarcar ou cancelar gratuitamente até{' '}
                    <strong className="text-ink/75">
                      {new Intl.DateTimeFormat('pt-BR', { timeZone: tz, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(starts - windowMs))}
                    </strong>
                    .
                  </>
                ) : (
                  <>O prazo para remarcar ou cancelar por aqui já passou. Fale diretamente com o estabelecimento.</>
                )}
              </p>
            </div>
            {withinWindow && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowReschedule((v) => !v);
                    setShowCancel(false);
                  }}
                  className="btn-secondary btn-sm"
                  aria-expanded={showReschedule}
                  data-testid="open-reschedule"
                >
                  <CalendarClock size={14} aria-hidden="true" /> {showReschedule ? 'Fechar' : 'Remarcar'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCancel((v) => !v);
                    setShowReschedule(false);
                  }}
                  className="btn-ghost btn-sm text-red-700"
                  aria-expanded={showCancel}
                  data-testid="open-cancel"
                >
                  <CalendarX2 size={14} aria-hidden="true" /> Cancelar
                </button>
              </div>
            )}
          </div>

          {cancelState && !cancelState.ok && <Notice error={cancelState.code} className="mt-3" />}
          {reschedState && !reschedState.ok && <Notice error={reschedState.code} className="mt-3" />}
          {cancelState?.ok && <Notice ok={cancelState.code} className="mt-3" />}
          {reschedState?.ok && <Notice ok={reschedState.code} className="mt-3" />}

          {showCancel && withinWindow && (
            <form action={cancelAction} className="mt-4 rounded-2xl border border-red-200 bg-red-50/60 p-4" data-testid="cancel-form">
              <input type="hidden" name="token" value={token} />
              <label htmlFor="cancel-reason" className="label">Quer nos contar o motivo? (opcional)</label>
              <input id="cancel-reason" name="reason" className="input" maxLength={300} placeholder="Ex.: imprevisto no trabalho" />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <SubmitButton pendingLabel="Cancelando…" variant="danger" className="btn-sm" confirm="Cancelar este agendamento? O horário voltará a ficar disponível." data-testid="submit-cancel">
                  <X size={14} aria-hidden="true" /> Confirmar cancelamento
                </SubmitButton>
                <button type="button" onClick={() => setShowCancel(false)} className="btn-ghost btn-sm">Voltar</button>
              </div>
            </form>
          )}

          {showReschedule && withinWindow && (
            <form action={reschedAction} className="mt-4 rounded-2xl bg-mist/70 p-4" data-testid="reschedule-form">
              <input type="hidden" name="token" value={token} />
              <input type="hidden" name="starts_at" value={slot ? new Date(slot.starts_at).toISOString() : ''} />
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label htmlFor="resched-date" className="label">Nova data</label>
                  <input
                    id="resched-date"
                    type="date"
                    className="input w-auto"
                    value={date}
                    min={today}
                    max={maxDate}
                    onChange={(e) => e.target.value && setDate(e.target.value)}
                  />
                </div>
                <p className="pb-2 text-xs text-ink/50">
                  Mesmo serviço ({booking.service_name}) e profissional ({booking.professional_name}).
                </p>
              </div>
              <div className="mt-3">
                <SlotsList
                  loading={loading}
                  slots={slots}
                  error={error}
                  timeZone={tz}
                  selectedKey={slot ? slotKey(slot) : null}
                  onSelect={(s) => setSlot(s)}
                  emptyLabel="Nenhum horário livre nesta data. Tente outro dia."
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <SubmitButton pendingLabel="Remarcando…" disabled={!slot} className="btn-sm" data-testid="submit-reschedule">
                  {loading ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <CalendarClock size={14} aria-hidden="true" />}
                  Confirmar novo horário
                </SubmitButton>
                {slot && (
                  <span className="text-xs font-semibold text-sage">
                    Novo horário: {formatDateTimeFull(slot.starts_at, tz)} às {formatTime(slot.starts_at, tz)}
                  </span>
                )}
              </div>
            </form>
          )}
        </div>
      )}

      {isScheduled && !isFuture && (
        <div className="flex items-start gap-2 rounded-2xl border border-ink/8 bg-white px-4 py-3 text-sm text-ink/60">
          <Clock size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          Este horário já passou. Se precisar de algo, fale com o estabelecimento.
        </div>
      )}

      {booking.status === 'canceled' && (
        <div className="rounded-2xl border border-ink/8 bg-white px-4 py-3 text-sm text-ink/60">
          Este agendamento foi cancelado. Para marcar outro horário, acesse a página do estabelecimento.
        </div>
      )}

      {booking.status === 'completed' && (
        <div className="rounded-2xl border border-sage/25 bg-sage/8 px-4 py-3 text-sm text-ink/70">
          Atendimento concluído. Obrigado pela preferência!
        </div>
      )}
      {booking.status === 'no_show' && (
        <div className={cn('rounded-2xl border border-ink/8 bg-white px-4 py-3 text-sm text-ink/60')}>
          Este agendamento foi registrado como ausência.
        </div>
      )}
    </div>
  );
}
