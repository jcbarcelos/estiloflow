'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Clock,
  CreditCard,
  Loader2,
  Lock,
  MailCheck,
  MapPin,
  Scissors,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { SlotsList, slotKey, useSlots } from '@/components/SlotsList';
import { cn } from '@/components/ui';
import { addDaysKey, formatDateKey, formatDuration, formatTime, todayKey, weekdayOfKey, WEEKDAY_SHORT } from '@/lib/datetime';
import { errorMessage } from '@/lib/errors';
import { formatBRL, fullName, maskPhoneInput } from '@/lib/format';
import type { PublicEstablishment, Slot } from '@/lib/types';

const STEPS = ['Serviço', 'Profissional', 'Data e hora', 'Seus dados'] as const;

function errText(code: string | null | undefined): string | null {
  if (!code) return null;
  return errorMessage(code, code);
}

export function BookingWizard({
  est,
  initialServiceId,
  userEmail,
}: {
  est: PublicEstablishment;
  initialServiceId?: string;
  userEmail?: string | null;
}) {
  const router = useRouter();
  const tz = est.timezone || 'America/Sao_Paulo';
  const today = todayKey(tz);
  const maxDate = addDaysKey(today, est.booking_rules.max_advance_days);

  const services = est.services ?? [];
  const [step, setStep] = useState(initialServiceId && services.some((s) => s.id === initialServiceId) ? 1 : 0);
  const [serviceId, setServiceId] = useState(
    initialServiceId && services.some((s) => s.id === initialServiceId) ? initialServiceId : '',
  );
  const [professionalId, setProfessionalId] = useState('');
  const [date, setDate] = useState(today);
  const [slot, setSlot] = useState<Slot | null>(null);

  const [name, setName] = useState('');
  const [birthdate, setBirthdate] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(userEmail ?? '');
  const [notes, setNotes] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [verifyId, setVerifyId] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [code, setCode] = useState('');

  const service = services.find((s) => s.id === serviceId) ?? null;
  const aptProfessionals = useMemo(
    () => est.professionals.filter((p) => service?.professional_ids.includes(p.id) && p.service_ids.includes(serviceId)),
    [est.professionals, service, serviceId],
  );
  const professionalsForDisplay = aptProfessionals.map((p) => ({ id: p.id, name: fullName(p.first_name, p.last_name) }));

  const slotsPayload = useMemo(
    () => (step === 2 && serviceId && date ? { establishmentId: est.id, serviceId, professionalId: professionalId || null, date } : null),
    [step, est.id, serviceId, professionalId, date],
  );
  const { loading: slotsLoading, slots, error: slotsError } = useSlots('/api/public/slots', slotsPayload, Boolean(slotsPayload));

  useEffect(() => {
    setSlot(null);
  }, [serviceId, professionalId, date]);

  useEffect(() => {
    setError(null);
  }, [step]);

  function goToStep(next: number) {
    setError(null);
    setStep(next);
  }

  function selectService(id: string) {
    if (id !== serviceId) {
      setServiceId(id);
      setProfessionalId('');
      setSlot(null);
    }
    goToStep(1);
  }

  function selectProfessional(id: string) {
    setProfessionalId(id);
    goToStep(2);
  }

  function canAdvanceFromStep3(): boolean {
    if (!slot) {
      setError('Escolha um horário disponível para continuar.');
      return false;
    }
    return true;
  }

  async function requestCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!slot || !service) return;
    if (name.trim().length < 2) return setError('Informe seu nome completo.');
    if (!birthdate) return setError('Informe sua data de nascimento.');
    if (birthdate > today) return setError('A data de nascimento não pode estar no futuro.');
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) return setError('Informe um telefone/WhatsApp válido com DDD.');
    if (!userEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return setError('Informe um e-mail válido.');

    setBusy(true);
    try {
      if (userEmail) {
        // Cliente logado: o agendamento é vinculado ao perfil sem necessidade de código.
        const res = await fetch('/api/public/bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            establishmentId: est.id,
            serviceId,
            professionalId: slot.professional_id,
            startsAt: new Date(slot.starts_at).toISOString(),
            clientName: name.trim(),
            birthdate,
            phone,
            notes,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(errText(json.code) ?? 'Não foi possível concluir o agendamento.');
          setBusy(false);
          return;
        }
        router.push(json.manage_url);
        return;
      }

      const res = await fetch('/api/public/codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose: 'guest_booking',
          email: email.trim(),
          establishmentId: est.id,
          serviceId,
          professionalId: slot.professional_id,
          startsAt: new Date(slot.starts_at).toISOString(),
          clientName: name.trim(),
          birthdate,
          phone,
          notes,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(errText(json.code) ?? 'Não foi possível enviar o código.');
        setBusy(false);
        return;
      }
      setVerifyId(json.verifyId);
      setDevCode(json.devCode ?? null);
      setCode('');
    } catch {
      setError('Falha de conexão. Tente novamente.');
    }
    setBusy(false);
  }

  async function confirmCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!verifyId) return;
    if (!/^\d{6}$/.test(code.trim())) return setError('Digite o código de 6 dígitos enviado por e-mail.');
    setBusy(true);
    try {
      const res = await fetch('/api/public/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), verifyId, code: code.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(errText(json.code) ?? 'Não foi possível confirmar o código.');
        setBusy(false);
        return;
      }
      router.push(json.manage_url);
    } catch {
      setError('Falha de conexão. Tente novamente.');
      setBusy(false);
    }
  }

  async function resendCode() {
    if (!slot || busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/public/codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose: 'guest_booking',
          email: email.trim(),
          establishmentId: est.id,
          serviceId,
          professionalId: slot.professional_id,
          startsAt: new Date(slot.starts_at).toISOString(),
          clientName: name.trim(),
          birthdate,
          phone,
          notes,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(errText(json.code) ?? 'Não foi possível reenviar o código.');
        setBusy(false);
        return;
      }
      setVerifyId(json.verifyId);
      setDevCode(json.devCode ?? null);
    } catch {
      setError('Falha de conexão. Tente novamente.');
    }
    setBusy(false);
  }

  const selectedProfName = slot
    ? professionalsForDisplay.find((p) => p.id === slot.professional_id)?.name ?? 'Profissional'
    : professionalId
      ? professionalsForDisplay.find((p) => p.id === professionalId)?.name ?? 'Profissional'
      : 'Qualquer profissional disponível';

  if (services.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-ink/15 bg-white px-5 py-8 text-center text-sm text-ink/60">
        Este estabelecimento ainda não tem serviços disponíveis para agendamento online.{' '}
        <Link href={`/e/${est.slug}`} className="font-bold" style={{ color: 'var(--t-primary)' }}>Voltar à página</Link>
      </div>
    );
  }

  // Etapa de verificação de e-mail (visitante)
  if (verifyId) {
    return (
      <div className="rounded-2xl border border-ink/8 bg-white p-5 shadow-soft sm:p-7" data-testid="wizard-code-step">
        <div className="flex items-center gap-3">
          <span className="tenant-primary-bg flex h-11 w-11 items-center justify-center rounded-2xl">
            <MailCheck size={20} aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">Confirme seu e-mail</h2>
            <p className="text-[13px] text-ink/55">
              Enviamos um código de 6 dígitos para <strong className="text-ink/80">{email.trim()}</strong>.
            </p>
          </div>
        </div>

        {devCode && (
          <div className="mt-4 rounded-xl border border-copper/30 bg-copper/10 px-4 py-3 text-sm text-[#7a4a2e]">
            <strong>Modo desenvolvimento:</strong> seu código é{' '}
            <span className="font-mono text-base font-bold tracking-widest">{devCode}</span>
          </div>
        )}

        <div className="mt-5 rounded-2xl bg-mist p-4 text-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-ink/40">Resumo do agendamento</p>
          <p className="mt-2 font-bold text-ink">{service?.name}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink/60">
            <span className="inline-flex items-center gap-1"><CalendarDays size={13} aria-hidden="true" /> {formatDateKey(date, { weekday: 'short', day: 'numeric', month: 'long' })}</span>
            {slot && <span className="inline-flex items-center gap-1"><Clock size={13} aria-hidden="true" /> {formatTime(slot.starts_at, tz)}</span>}
            <span className="inline-flex items-center gap-1"><UserRound size={13} aria-hidden="true" /> {selectedProfName}</span>
          </p>
        </div>

        <form onSubmit={confirmCode} className="mt-5 space-y-4" noValidate>
          {error && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{error}</div>
          )}
          <div>
            <label htmlFor="booking-code" className="label">Código recebido por e-mail *</label>
            <input
              id="booking-code"
              className="input text-center font-mono text-xl font-bold tracking-[0.4em]"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              autoFocus
            />
            <p className="hint">O código expira em 15 minutos. Não encontrou? Confira o spam ou reenvie.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" disabled={busy} className="tenant-btn px-5 py-2.5 disabled:opacity-60" data-testid="confirm-booking-code">
              {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <ShieldCheck size={16} aria-hidden="true" />}
              Confirmar agendamento
            </button>
            <button type="button" onClick={resendCode} disabled={busy} className="tenant-btn-outline px-4 py-2.5 disabled:opacity-60">
              Reenviar código
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setVerifyId(null);
                setDevCode(null);
                setCode('');
                setError(null);
              }}
              className="btn-ghost text-xs"
            >
              Corrigir e-mail
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="booking-wizard">
      {/* Indicador de etapas */}
      <ol className="flex flex-wrap items-center gap-1.5 text-xs sm:gap-2">
        {STEPS.map((label, i) => {
          const done = i < step;
          const active = i === step;
          return (
            <li key={label} className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={i > step}
                onClick={() => i < step && goToStep(i)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-bold transition disabled:cursor-default',
                  active ? 'tenant-primary-bg' : done ? 'bg-white text-ink/70 shadow-soft hover:text-ink' : 'bg-white/60 text-ink/35',
                )}
                data-testid={`wizard-step-${i}`}
              >
                <span className={cn('flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-extrabold', active ? 'bg-white/25' : done ? 'bg-sage text-white' : 'bg-ink/10')}>
                  {done ? <Check size={10} aria-hidden="true" /> : i + 1}
                </span>
                {label}
              </button>
              {i < STEPS.length - 1 && <span className="h-px w-3 bg-ink/15" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>

      <div className="rounded-2xl border border-ink/8 bg-white p-5 shadow-soft sm:p-7">
        {error && (
          <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800" data-testid="wizard-error">
            {error}
          </div>
        )}

        {/* Etapa 1 — Serviço */}
        {step === 0 && (
          <div data-testid="wizard-service-step">
            <h2 className="font-display text-xl font-semibold text-ink">Qual serviço você quer agendar?</h2>
            <p className="mt-1 text-[13px] text-ink/55">Escolha um serviço para ver os profissionais disponíveis.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {services.map((s) => {
                const active = serviceId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => selectService(s.id)}
                    data-testid={`service-option-${s.id}`}
                    className={cn(
                      'flex items-start justify-between gap-3 rounded-2xl border p-4 text-left transition',
                      active ? 'border-transparent bg-[var(--t-primary-soft)] ring-2 ring-[var(--t-primary)]' : 'border-ink/10 bg-white hover:border-[var(--t-primary)]/40 hover:bg-mist/50',
                    )}
                  >
                    <div className="min-w-0">
                      <p className="text-[15px] font-extrabold text-ink">{s.name}</p>
                      {s.description && <p className="mt-1 text-xs leading-relaxed text-ink/55">{s.description}</p>}
                      <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-ink/45">
                        <Clock size={13} aria-hidden="true" /> {formatDuration(s.duration_minutes)}
                      </p>
                    </div>
                    <span className="shrink-0 font-display text-lg font-semibold" style={{ color: 'var(--t-primary)' }}>
                      {formatBRL(s.price_cents)}
                    </span>
                  </button>
                );
              })}
            </div>
            {serviceId && (
              <div className="mt-5 flex justify-end">
                <button type="button" onClick={() => goToStep(1)} className="tenant-btn px-5 py-2.5" data-testid="wizard-next-1">
                  Continuar <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Etapa 2 — Profissional */}
        {step === 1 && service && (
          <div data-testid="wizard-professional-step">
            <h2 className="font-display text-xl font-semibold text-ink">Com quem você quer ser atendido?</h2>
            <p className="mt-1 text-[13px] text-ink/55">
              {service.name} · {formatDuration(service.duration_minutes)} · {formatBRL(service.price_cents)}
            </p>
            {aptProfessionals.length === 0 ? (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                Nenhum profissional habilitado para este serviço no momento. Escolha outro serviço ou entre em contato com o
                estabelecimento.
              </div>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => selectProfessional('')}
                  data-testid="professional-option-any"
                  className="flex items-center gap-3 rounded-2xl border border-ink/10 bg-white p-4 text-left transition hover:border-[var(--t-primary)]/40 hover:bg-mist/50"
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--t-primary-soft)]" style={{ color: 'var(--t-primary)' }}>
                    <Scissors size={20} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[15px] font-extrabold text-ink">Qualquer profissional</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink/55">Mostramos os primeiros horários livres da equipe.</p>
                  </div>
                </button>
                {aptProfessionals.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectProfessional(p.id)}
                    data-testid={`professional-option-${p.id}`}
                    className="flex items-center gap-3 rounded-2xl border border-ink/10 bg-white p-4 text-left transition hover:border-[var(--t-primary)]/40 hover:bg-mist/50"
                  >
                    {p.photo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.photo_url} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />
                    ) : (
                      <span
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-extrabold text-white"
                        style={{ backgroundColor: p.color || 'var(--t-primary)' }}
                      >
                        {p.first_name.slice(0, 1).toUpperCase()}
                        {p.last_name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-extrabold text-ink">{fullName(p.first_name, p.last_name)}</p>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink/55">{p.bio || 'Profissional da equipe'}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
            <div className="mt-5 flex justify-between">
              <button type="button" onClick={() => goToStep(0)} className="btn-ghost px-3">
                <ArrowLeft size={15} aria-hidden="true" /> Voltar
              </button>
            </div>
          </div>
        )}

        {/* Etapa 3 — Data e hora */}
        {step === 2 && service && (
          <div data-testid="wizard-datetime-step">
            <h2 className="font-display text-xl font-semibold text-ink">Escolha o dia e o horário</h2>
            <p className="mt-1 text-[13px] text-ink/55">
              {service.name} · {selectedProfName}
            </p>

            <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
              {Array.from({ length: 7 }, (_, i) => addDaysKey(today, i)).map((d) => {
                const active = date === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDate(d)}
                    data-testid={`day-option-${d}`}
                    className={cn(
                      'flex min-w-[68px] shrink-0 flex-col items-center rounded-2xl border px-3 py-2.5 transition',
                      active ? 'tenant-primary-bg border-transparent shadow-soft' : 'border-ink/10 bg-white text-ink hover:border-[var(--t-primary)]/40',
                    )}
                  >
                    <span className={cn('text-[10px] font-extrabold uppercase tracking-wider', active ? 'opacity-80' : 'text-ink/40')}>
                      {WEEKDAY_SHORT[weekdayOfKey(d)]}
                    </span>
                    <span className="text-lg font-extrabold tabular-nums">{d.slice(8, 10)}</span>
                    <span className={cn('text-[10px] font-semibold', active ? 'opacity-80' : 'text-ink/40')}>{d.slice(5, 7)}/{d.slice(0, 4).slice(2)}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label htmlFor="booking-date" className="text-xs font-bold text-ink/55">Outra data:</label>
              <input
                id="booking-date"
                type="date"
                value={date}
                min={today}
                max={maxDate}
                onChange={(e) => e.target.value && setDate(e.target.value)}
                className="tenant-input w-auto py-1.5 text-xs"
              />
              <span className="text-xs text-ink/45">Agenda aberta até {est.booking_rules.max_advance_days} dias à frente.</span>
            </div>

            <div className="mt-5">
              <p className="mb-2 text-sm font-bold text-ink">
                Horários livres em {formatDateKey(date, { weekday: 'long', day: 'numeric', month: 'long' })}
              </p>
              <SlotsList
                loading={slotsLoading}
                slots={slots}
                error={slotsError}
                timeZone={tz}
                selectedKey={slot ? slotKey(slot) : null}
                onSelect={(s) => {
                  setSlot(s);
                  setError(null);
                }}
                professionals={professionalId ? undefined : professionalsForDisplay}
                emptyLabel="Nenhum horário livre nesta data. Tente outro dia ou outro profissional."
              />
            </div>

            <div className="mt-5 flex items-center justify-between gap-2">
              <button type="button" onClick={() => goToStep(1)} className="btn-ghost px-3">
                <ArrowLeft size={15} aria-hidden="true" /> Voltar
              </button>
              <button
                type="button"
                onClick={() => canAdvanceFromStep3() && goToStep(3)}
                disabled={!slot}
                className="tenant-btn px-5 py-2.5 disabled:opacity-50"
                data-testid="wizard-next-3"
              >
                Continuar <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Etapa 4 — Dados do cliente */}
        {step === 3 && service && slot && (
          <form onSubmit={requestCode} noValidate data-testid="wizard-details-step">
            <h2 className="font-display text-xl font-semibold text-ink">Só falta identificar você</h2>
            <p className="mt-1 text-[13px] text-ink/55">
              Seu histórico fica salvo mesmo sem criar conta. Usamos o e-mail para enviar a confirmação e o link de gestão.
            </p>

            <div className="mt-4 rounded-2xl bg-mist p-4 text-sm">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink/40">Resumo</p>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-ink/70">
                <span className="inline-flex items-center gap-1.5 font-bold text-ink"><Scissors size={13} aria-hidden="true" /> {service.name}</span>
                <span className="inline-flex items-center gap-1.5"><CalendarDays size={13} aria-hidden="true" /> {formatDateKey(date, { weekday: 'short', day: 'numeric', month: 'long' })} às {formatTime(slot.starts_at, tz)}</span>
                <span className="inline-flex items-center gap-1.5"><UserRound size={13} aria-hidden="true" /> {selectedProfName}</span>
                <span className="inline-flex items-center gap-1.5 font-bold" style={{ color: 'var(--t-primary)' }}><CreditCard size={13} aria-hidden="true" /> {formatBRL(service.price_cents)}</span>
              </div>
            </div>

            {userEmail && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-sage/25 bg-sage/8 px-4 py-3 text-[13px] text-ink/70">
                <ShieldCheck size={16} className="mt-0.5 shrink-0 text-sage" aria-hidden="true" />
                <span>
                  Você está conectado como <strong>{userEmail}</strong>. O agendamento entra automaticamente no seu histórico.
                </span>
              </div>
            )}

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="bk-name" className="label">Nome completo *</label>
                <input id="bk-name" className="tenant-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Como você quer ser chamado(a)" autoComplete="name" required maxLength={120} />
              </div>
              <div>
                <label htmlFor="bk-birth" className="label">Data de nascimento *</label>
                <input id="bk-birth" type="date" className="tenant-input" value={birthdate} onChange={(e) => setBirthdate(e.target.value)} max={today} required />
                <p className="hint">Obrigatória para o seu cadastro no estabelecimento.</p>
              </div>
              <div>
                <label htmlFor="bk-phone" className="label">Telefone / WhatsApp *</label>
                <input id="bk-phone" type="tel" inputMode="tel" className="tenant-input" value={phone} onChange={(e) => setPhone(maskPhoneInput(e.target.value))} placeholder="(11) 98765-4321" autoComplete="tel" required />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="bk-email" className="label">E-mail *</label>
                <input
                  id="bk-email"
                  type="email"
                  className="tenant-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@email.com"
                  autoComplete="email"
                  readOnly={Boolean(userEmail)}
                  required
                />
                {!userEmail && <p className="hint">Enviaremos um código de 6 dígitos para confirmar este e-mail. Nada de spam.</p>}
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="bk-notes" className="label">Observações (opcional)</label>
                <textarea id="bk-notes" rows={2} className="tenant-input resize-none" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="Alguma preferência ou informação importante para o atendimento?" />
              </div>
            </div>

            {est.booking_rules.min_notice_minutes > 0 && (
              <p className="mt-4 text-xs leading-relaxed text-ink/45">
                Agendamentos precisam de pelo menos {est.booking_rules.min_notice_minutes} min de antecedência. Cancelamentos e
                remarcações pelo link são permitidos até {Math.max(0, est.booking_rules.cancel_window_minutes)} min antes do horário.
              </p>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
              <button type="button" onClick={() => goToStep(2)} className="btn-ghost px-3" disabled={busy}>
                <ArrowLeft size={15} aria-hidden="true" /> Voltar
              </button>
              <button type="submit" disabled={busy} className="tenant-btn px-6 py-3 disabled:opacity-60" data-testid="submit-booking">
                {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Lock size={15} aria-hidden="true" />}
                {userEmail ? 'Confirmar agendamento' : 'Receber código por e-mail'}
              </button>
            </div>
          </form>
        )}
      </div>

      <p className="flex items-center justify-center gap-1.5 text-center text-xs text-ink/40">
        <MapPin size={12} aria-hidden="true" /> {est.name} · {est.booking_rules.slot_interval_minutes} min de intervalo entre horários · horário de {tz.split('/').pop()?.replace(/_/g, ' ')}
      </p>
    </div>
  );
}
