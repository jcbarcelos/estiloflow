'use client';

import { useActionState, useEffect, useMemo, useState } from 'react';
import { CalendarClock, Check, X } from 'lucide-react';
import { rescheduleAppointmentAction, updateAppointmentAction } from '@/app/painel/agenda/actions';
import { Notice } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { SlotsList, slotKey, useSlots } from '@/components/SlotsList';
import { addDaysKey } from '@/lib/datetime';
import type { Slot } from '@/lib/types';

export function AppointmentRowActions({
  appointmentId,
  status,
  serviceId,
  professionalId,
  timeZone,
  today,
  maxDate,
  currentDateKey,
  allowEdit = true,
}: {
  appointmentId: string;
  status: string;
  serviceId: string;
  professionalId: string;
  timeZone: string;
  today: string;
  maxDate: string;
  currentDateKey: string;
  allowEdit?: boolean;
}) {
  const [statusState, statusAction] = useActionState(updateAppointmentAction, null);
  const [rescheduleState, rescheduleAction] = useActionState(rescheduleAppointmentAction, null);
  const [showReschedule, setShowReschedule] = useState(false);
  const [date, setDate] = useState(currentDateKey);
  const [slot, setSlot] = useState<Slot | null>(null);

  const payload = useMemo(
    () => (showReschedule && serviceId && professionalId && date ? { serviceId, professionalId, date, excludeAppointmentId: appointmentId } : null),
    [showReschedule, serviceId, professionalId, date, appointmentId],
  );
  const { loading, slots, error } = useSlots('/api/panel/slots', payload, showReschedule && Boolean(payload));

  useEffect(() => {
    setSlot(null);
  }, [date]);

  useEffect(() => {
    if (rescheduleState?.ok) {
      setShowReschedule(false);
      setSlot(null);
    }
  }, [rescheduleState]);

  if (status !== 'scheduled') return null;

  return (
    <div className="no-print mt-3 border-t border-ink/6 pt-3" data-testid={`actions-${appointmentId}`}>
      {statusState && !statusState.ok && <Notice error={statusState.code} className="mb-2" />}
      {rescheduleState && !rescheduleState.ok && <Notice error={rescheduleState.code} className="mb-2" />}
      {rescheduleState?.ok && <Notice ok={rescheduleState.code} className="mb-2" />}
      {!allowEdit ? (
        <p className="text-xs text-ink/45">Novas alterações ficam disponíveis após a regularização da assinatura.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <form action={statusAction}>
              <input type="hidden" name="appointment_id" value={appointmentId} />
              <input type="hidden" name="status" value="completed" />
              <SubmitButton
                pendingLabel="Concluindo…"
                className="btn-sm"
                confirm="Marcar este atendimento como concluído? A receita será lançada no financeiro (se disponível) e o horário será liberado."
              >
                <Check size={14} aria-hidden="true" /> Concluir
              </SubmitButton>
            </form>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setShowReschedule((v) => !v)} aria-expanded={showReschedule}>
              <CalendarClock size={14} aria-hidden="true" /> {showReschedule ? 'Fechar remarcação' : 'Remarcar'}
            </button>
            <form action={statusAction}>
              <input type="hidden" name="appointment_id" value={appointmentId} />
              <input type="hidden" name="status" value="no_show" />
              <SubmitButton
                pendingLabel="Registrando…"
                variant="secondary"
                className="btn-sm"
                confirm="Registrar que o cliente não compareceu?"
              >
                Não compareceu
              </SubmitButton>
            </form>
            <form action={statusAction}>
              <input type="hidden" name="appointment_id" value={appointmentId} />
              <input type="hidden" name="status" value="canceled" />
              <SubmitButton
                pendingLabel="Cancelando…"
                variant="danger"
                className="btn-sm"
                confirm="Cancelar este agendamento? O horário volta a ficar disponível e o cliente é avisado por e-mail."
              >
                <X size={14} aria-hidden="true" /> Cancelar
              </SubmitButton>
            </form>
          </div>

          {showReschedule && (
            <form action={rescheduleAction} className="mt-3 rounded-2xl border border-ink/8 bg-mist/60 p-4">
              <input type="hidden" name="appointment_id" value={appointmentId} />
              <input type="hidden" name="starts_at" value={slot ? new Date(slot.starts_at).toISOString() : ''} />
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="label" htmlFor={`resched-date-${appointmentId}`}>Nova data</label>
                  <input
                    id={`resched-date-${appointmentId}`}
                    type="date"
                    className="input w-auto"
                    value={date}
                    min={today}
                    max={maxDate}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>
                <p className="pb-2 text-xs text-ink/50">Escolha um novo horário livre para o mesmo serviço e profissional.</p>
              </div>
              <div className="mt-3">
                <SlotsList
                  loading={loading}
                  slots={slots}
                  error={error}
                  timeZone={timeZone}
                  selectedKey={slot ? slotKey(slot) : null}
                  onSelect={(s) => setSlot(s)}
                />
              </div>
              <div className="mt-3">
                <SubmitButton pendingLabel="Remarcando…" size="sm" disabled={!slot}>
                  Confirmar novo horário
                </SubmitButton>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}
