'use client';

import { useActionState, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarPlus, UserPlus, Users } from 'lucide-react';
import { createAppointmentAction } from '@/app/painel/agenda/actions';
import { Notice, cn } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { SlotsList, slotKey, useSlots } from '@/components/SlotsList';
import { formatDuration } from '@/lib/datetime';
import { formatBRL } from '@/lib/format';
import { maskPhoneInput } from '@/lib/format';
import type { Slot } from '@/lib/types';

export interface ServiceOption {
  id: string;
  name: string;
  duration_minutes: number;
  price_cents: number;
}

export interface ProfessionalOption {
  id: string;
  name: string;
}

export interface ClientOption {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
}

export function NewAppointmentForm({
  services,
  professionals,
  clients,
  timeZone,
  today,
  maxDate,
  fixedProfessionalId = null,
  defaultDate,
  disabled = false,
}: {
  services: ServiceOption[];
  professionals: ProfessionalOption[];
  clients: ClientOption[];
  timeZone: string;
  today: string;
  maxDate: string;
  fixedProfessionalId?: string | null;
  defaultDate?: string;
  disabled?: boolean;
}) {
  const [state, action] = useActionState(createAppointmentAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  const [serviceId, setServiceId] = useState('');
  const [professionalId, setProfessionalId] = useState(fixedProfessionalId ?? '');
  const [date, setDate] = useState(defaultDate ?? today);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [clientMode, setClientMode] = useState<'new' | 'existing'>('new');
  const [clientId, setClientId] = useState('');
  const [phone, setPhone] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const payload = useMemo(
    () => (serviceId && date ? { serviceId, professionalId: professionalId || null, date } : null),
    [serviceId, professionalId, date],
  );
  const { loading, slots, error } = useSlots('/api/panel/slots', payload, !disabled && Boolean(payload));

  // Trocar serviço, profissional ou data invalida o horário escolhido.
  useEffect(() => {
    setSlot(null);
  }, [serviceId, professionalId, date]);

  useEffect(() => {
    if (state?.ok) {
      setServiceId('');
      setProfessionalId(fixedProfessionalId ?? '');
      setDate(today);
      setSlot(null);
      setClientMode('new');
      setClientId('');
      setPhone('');
      setLocalError(null);
      formRef.current?.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const selectedService = services.find((s) => s.id === serviceId);

  function handleSlotSelect(s: Slot) {
    setSlot((prev) => (prev && slotKey(prev) === slotKey(s) ? null : s));
    setLocalError(null);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    if (disabled) {
      e.preventDefault();
      return;
    }
    if (!serviceId || !slot) {
      e.preventDefault();
      setLocalError('Escolha o serviço, a data e um horário disponível.');
      return;
    }
    if (clientMode === 'existing' && !clientId) {
      e.preventDefault();
      setLocalError('Selecione o cliente cadastrado.');
      return;
    }
    if (clientMode === 'new') {
      const name = String(new FormData(e.currentTarget).get('client_name') ?? '').trim();
      const email = String(new FormData(e.currentTarget).get('client_email') ?? '').trim();
      if (name.length < 2) {
        e.preventDefault();
        setLocalError('Informe o nome do cliente.');
        return;
      }
      if (!phone.trim() && !email) {
        e.preventDefault();
        setLocalError('Informe telefone/WhatsApp ou e-mail do cliente.');
        return;
      }
    }
    setLocalError(null);
  }

  if (services.length === 0 || professionals.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-ink/15 bg-mist/70 px-4 py-4 text-sm leading-relaxed text-ink/60">
        Para criar agendamentos, cadastre pelo menos um <strong>serviço ativo</strong> e um <strong>profissional ativo com
        serviços habilitados e turnos de atendimento</strong>.
      </div>
    );
  }

  return (
    <form ref={formRef} action={action} onSubmit={handleSubmit} className="space-y-5" noValidate data-testid="new-appointment-form">
      <Notice error={disabled ? 'ACESSO_BLOQUEADO' : localError} />
      {state && !state.ok && <Notice error={state.code} />}
      {state?.ok && <Notice ok={state.code} />}

      <input type="hidden" name="service_id" value={serviceId} />
      <input type="hidden" name="professional_id" value={slot?.professional_id ?? ''} />
      <input type="hidden" name="starts_at" value={slot ? new Date(slot.starts_at).toISOString() : ''} />
      <input type="hidden" name="client_id" value={clientMode === 'existing' ? clientId : ''} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor="appt-service" className="label">Serviço *</label>
          <select id="appt-service" className="input" value={serviceId} onChange={(e) => setServiceId(e.target.value)} disabled={disabled}>
            <option value="">Selecione o serviço</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {formatDuration(s.duration_minutes)} · {formatBRL(s.price_cents)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="appt-professional" className="label">Profissional</label>
          {fixedProfessionalId ? (
            <input className="input" value={professionals[0]?.name ?? ''} readOnly disabled />
          ) : (
            <select
              id="appt-professional"
              className="input"
              value={professionalId}
              onChange={(e) => setProfessionalId(e.target.value)}
              disabled={disabled}
            >
              <option value="">Qualquer profissional disponível</option>
              {professionals.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          )}
        </div>
        <div>
          <label htmlFor="appt-date" className="label">Data *</label>
          <input
            id="appt-date"
            type="date"
            className="input"
            value={date}
            min={today}
            max={maxDate}
            onChange={(e) => setDate(e.target.value)}
            disabled={disabled}
          />
        </div>
      </div>

      <div>
        <p className="label">Horário disponível * {selectedService ? <span className="font-normal text-ink/45">· {selectedService.name}</span> : null}</p>
        {!payload ? (
          <p className="text-sm text-ink/50">Escolha o serviço e a data para ver os horários livres.</p>
        ) : (
          <SlotsList
            loading={loading}
            slots={slots}
            error={error}
            timeZone={timeZone}
            selectedKey={slot ? slotKey(slot) : null}
            onSelect={handleSlotSelect}
            professionals={professionalId ? undefined : professionals}
          />
        )}
        {slot && (
          <p className="mt-2 text-xs font-semibold text-sage">
            Horário escolhido: {professionals.find((p) => p.id === slot.professional_id)?.name ?? 'profissional'} —{' '}
            {new Intl.DateTimeFormat('pt-BR', { timeZone, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(slot.starts_at))}
          </p>
        )}
      </div>

      <div className="rounded-2xl border border-ink/8 bg-mist/50 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold text-ink">Cliente</p>
          <div className="inline-flex rounded-xl bg-white p-0.5 shadow-[inset_0_0_0_1px_rgba(27,26,31,0.08)]">
            <button
              type="button"
              onClick={() => setClientMode('new')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-bold transition',
                clientMode === 'new' ? 'bg-plum text-white' : 'text-ink/55 hover:text-ink',
              )}
            >
              <UserPlus size={13} aria-hidden="true" /> Novo cliente
            </button>
            <button
              type="button"
              onClick={() => setClientMode('existing')}
              disabled={clients.length === 0}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-bold transition disabled:opacity-40',
                clientMode === 'existing' ? 'bg-plum text-white' : 'text-ink/55 hover:text-ink',
              )}
            >
              <Users size={13} aria-hidden="true" /> Já cadastrado
            </button>
          </div>
        </div>

        {clientMode === 'existing' ? (
          <div>
            <label htmlFor="appt-client" className="label">Cliente cadastrado *</label>
            <select id="appt-client" className="input" value={clientId} onChange={(e) => setClientId(e.target.value)} disabled={disabled}>
              <option value="">Selecione o cliente</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}{c.phone ? ` · ${c.phone}` : c.email ? ` · ${c.email}` : ''}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="appt-client-name" className="label">Nome completo *</label>
              <input id="appt-client-name" name="client_name" className="input" placeholder="Ex.: Mariana Alves" autoComplete="off" disabled={disabled} />
            </div>
            <div>
              <label htmlFor="appt-client-phone" className="label">Telefone / WhatsApp</label>
              <input
                id="appt-client-phone"
                name="client_phone"
                className="input"
                placeholder="(11) 98765-4321"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(maskPhoneInput(e.target.value))}
                disabled={disabled}
              />
            </div>
            <div>
              <label htmlFor="appt-client-email" className="label">E-mail</label>
              <input id="appt-client-email" name="client_email" type="email" className="input" placeholder="cliente@email.com" autoComplete="off" disabled={disabled} />
              <p className="hint">Se informado, o cliente recebe a confirmação com link para confirmar, remarcar ou cancelar.</p>
            </div>
            <div>
              <label htmlFor="appt-client-birthdate" className="label">Data de nascimento</label>
              <input id="appt-client-birthdate" name="client_birthdate" type="date" className="input" max={today} disabled={disabled} />
              <p className="hint">Opcional. Usada em campanhas de aniversário (CRM).</p>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="appt-notes" className="label">Observações</label>
              <textarea id="appt-notes" name="notes" rows={2} className="input resize-none" placeholder="Preferências, alergias, detalhes do atendimento…" maxLength={500} disabled={disabled} />
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pendingLabel="Criando agendamento…" disabled={disabled} className="px-5" data-testid="submit-appointment">
          <CalendarPlus size={16} aria-hidden="true" /> Confirmar agendamento
        </SubmitButton>
        <span className="text-xs text-ink/45">Conflitos de horário são impedidos pelo banco de dados.</span>
      </div>
    </form>
  );
}
