import Link from 'next/link';
import { CalendarOff, Clock, Plus, Save, Settings2, Trash2 } from 'lucide-react';
import { SubmitButton } from '@/components/SubmitButton';
import { Notice, PageHeader, SectionCard, cn } from '@/components/ui';
import { noticeParams } from '@/lib/errors';
import { COMMON_TIMEZONES, WEEKDAY_LABEL, formatDateKeyLong, todayKey } from '@/lib/datetime';
import { requireOwnerPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import {
  addBusinessHoursAction,
  addHolidayAction,
  removeBusinessHoursAction,
  removeHolidayAction,
  updateBookingRulesAction,
  updateBusinessHoursAction,
} from './actions';

export const metadata = { title: 'Horários' };

export default async function HorariosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { estId } = await requireOwnerPage();
  const sp = await searchParams;
  const { error, ok } = noticeParams(sp);
  const supabase = await createClient();

  const [{ data: est }, { data: hoursData }, { data: holidaysData }] = await Promise.all([
    supabase
      .from('establishments')
      .select('timezone,slot_interval_minutes,min_notice_minutes,cancel_window_minutes,max_advance_days')
      .eq('id', estId)
      .single(),
    supabase.from('business_hours').select('id,weekday,opens_at,closes_at').eq('establishment_id', estId).order('weekday').order('opens_at'),
    supabase.from('holidays').select('id,date,name').eq('establishment_id', estId).order('date'),
  ]);

  const tz: string = (est?.timezone as string | undefined) ?? 'America/Sao_Paulo';
  const hours = (hoursData ?? []) as Array<{ id: string; weekday: number; opens_at: string; closes_at: string }>;
  const holidays = (holidaysData ?? []) as Array<{ id: string; date: string; name: string }>;
  const today = todayKey(tz);
  const upcomingHolidays = holidays.filter((h) => h.date >= today);
  const pastHolidays = holidays.filter((h) => h.date < today);
  const byDay = new Map<number, typeof hours>();
  for (const h of hours) {
    const list = byDay.get(h.weekday) ?? [];
    list.push(h);
    byDay.set(h.weekday, list);
  }

  return (
    <div data-testid="horarios-page">
      <PageHeader
        eyebrow="Funcionamento"
        title="Horários e regras de agendamento"
        subtitle="Defina quando o estabelecimento abre, pausas (ex.: almoço), feriados e as regras usadas para calcular os horários livres. Os turnos de cada profissional precisam caber nesses períodos."
      />

      <Notice error={error} ok={ok} className="mb-5" />

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        {/* Funcionamento semanal */}
        <SectionCard
          title="Horário de funcionamento"
          description="Um dia pode ter mais de um período (ex.: 09h–12h e 13h–18h). Períodos não podem se sobrepor."
        >
          <ul className="space-y-2" data-testid="business-hours-list">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => {
              const list = byDay.get(d) ?? [];
              return (
                <li key={d} className={cn('rounded-2xl border px-4 py-3', list.length ? 'border-ink/8 bg-white' : 'border-dashed border-ink/12 bg-mist/40')}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn('w-[104px] shrink-0 text-sm font-extrabold', list.length ? 'text-ink' : 'text-ink/40')}>{WEEKDAY_LABEL[d]}</span>
                    {list.length === 0 ? (
                      <span className="text-xs font-semibold text-ink/40">Fechado</span>
                    ) : (
                      <div className="flex flex-1 flex-wrap items-center gap-2">
                        {list.map((h) => (
                          <div key={h.id} className="flex items-center gap-1 rounded-xl bg-mist px-2 py-1">
                            <form action={updateBusinessHoursAction} className="flex items-center gap-1">
                              <input type="hidden" name="id" value={h.id} />
                              <input type="time" name="opens_at" defaultValue={h.opens_at.slice(0, 5)} className="rounded-lg border border-ink/10 bg-white px-1.5 py-1 text-xs font-bold tabular-nums text-ink" aria-label={`Abertura ${WEEKDAY_LABEL[d]}`} />
                              <span className="text-xs font-bold text-ink/40">até</span>
                              <input type="time" name="closes_at" defaultValue={h.closes_at.slice(0, 5)} className="rounded-lg border border-ink/10 bg-white px-1.5 py-1 text-xs font-bold tabular-nums text-ink" aria-label={`Fechamento ${WEEKDAY_LABEL[d]}`} />
                              <SubmitButton pendingLabel="…" variant="ghost" size="sm" className="px-1.5 py-1" data-testid={`save-hours-${h.id}`}>
                                <Save size={13} aria-hidden="true" />
                              </SubmitButton>
                            </form>
                            <form action={removeBusinessHoursAction}>
                              <input type="hidden" name="id" value={h.id} />
                              <SubmitButton pendingLabel="…" variant="ghost" size="sm" className="px-1.5 py-1 text-red-700" confirm={`Remover este período de ${WEEKDAY_LABEL[d]}?`}>
                                <Trash2 size={13} aria-hidden="true" />
                              </SubmitButton>
                            </form>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <form action={addBusinessHoursAction} className="mt-4 space-y-3 rounded-2xl bg-mist/60 p-4" data-testid="add-hours-form">
            <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-ink/50">
              <Plus size={13} aria-hidden="true" /> Adicionar período de funcionamento
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="bh-weekday" className="label">Dia *</label>
                <select id="bh-weekday" name="weekday" className="input" defaultValue={1}>
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                    <option key={d} value={d}>{WEEKDAY_LABEL[d]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="bh-open" className="label">Abre *</label>
                <input id="bh-open" name="opens_at" type="time" className="input" defaultValue="09:00" required />
              </div>
              <div>
                <label htmlFor="bh-close" className="label">Fecha *</label>
                <input id="bh-close" name="closes_at" type="time" className="input" defaultValue="18:00" required />
              </div>
            </div>
            <SubmitButton pendingLabel="Adicionando…" size="sm" data-testid="add-hours-submit">
              <Clock size={14} aria-hidden="true" /> Adicionar horário
            </SubmitButton>
            <p className="text-xs leading-relaxed text-ink/45">
              Ao alterar o funcionamento, revise os turnos dos profissionais em <Link href="/painel/equipe" className="link">Equipe</Link>:
              eles precisam estar cobertos por estes períodos.
            </p>
          </form>
        </SectionCard>

        <div className="space-y-6">
          {/* Regras de agendamento */}
          <SectionCard title="Regras de agendamento" description="Valem para a página pública, o painel e o modo profissional.">
            <form action={updateBookingRulesAction} className="space-y-4" data-testid="booking-rules-form">
              <div>
                <label htmlFor="tz" className="label">Fuso horário do estabelecimento *</label>
                <select id="tz" name="timezone" className="input" defaultValue={tz}>
                  {COMMON_TIMEZONES.map((z) => (
                    <option key={z.value} value={z.value}>{z.label}</option>
                  ))}
                </select>
                <p className="hint">Todos os horários exibidos e interpretados usam este fuso (horário de verão é tratado automaticamente).</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="slot-interval" className="label">Intervalo entre horários (min) *</label>
                  <input id="slot-interval" name="slot_interval_minutes" type="number" min={5} max={120} step={5} className="input" defaultValue={est?.slot_interval_minutes ?? 30} required />
                  <p className="hint">Ex.: 30 gera opções 09:00, 09:30, 10:00…</p>
                </div>
                <div>
                  <label htmlFor="min-notice" className="label">Antecedência mínima (min) *</label>
                  <input id="min-notice" name="min_notice_minutes" type="number" min={0} max={10080} step={15} className="input" defaultValue={est?.min_notice_minutes ?? 60} required />
                  <p className="hint">Tempo mínimo entre agora e o início do atendimento.</p>
                </div>
                <div>
                  <label htmlFor="cancel-window" className="label">Prazo p/ cancelar/remarcar (min) *</label>
                  <input id="cancel-window" name="cancel_window_minutes" type="number" min={0} max={10080} step={15} className="input" defaultValue={est?.cancel_window_minutes ?? 120} required />
                  <p className="hint">Pelo link público e pela área do cliente.</p>
                </div>
                <div>
                  <label htmlFor="max-advance" className="label">Agenda aberta por (dias) *</label>
                  <input id="max-advance" name="max_advance_days" type="number" min={1} max={365} className="input" defaultValue={est?.max_advance_days ?? 60} required />
                  <p className="hint">Quantos dias à frente o cliente pode agendar.</p>
                </div>
              </div>
              <SubmitButton pendingLabel="Salvando…" data-testid="booking-rules-submit">
                <Settings2 size={15} aria-hidden="true" /> Salvar regras
              </SubmitButton>
            </form>
          </SectionCard>

          {/* Feriados e folgas */}
          <SectionCard
            title="Feriados e folgas"
            description="Nestes dias o estabelecimento não abre e não há horários disponíveis."
          >
            <form action={addHolidayAction} className="grid gap-3 sm:grid-cols-[150px_1fr_auto] sm:items-end" data-testid="add-holiday-form">
              <div>
                <label htmlFor="holiday-date" className="label">Data *</label>
                <input id="holiday-date" name="date" type="date" className="input" required />
              </div>
              <div>
                <label htmlFor="holiday-name" className="label">Descrição</label>
                <input id="holiday-name" name="name" className="input" maxLength={120} placeholder="Ex.: Aniversário da cidade" />
              </div>
              <SubmitButton pendingLabel="…" size="sm" className="h-[42px]" data-testid="add-holiday-submit">
                <Plus size={14} aria-hidden="true" /> Adicionar
              </SubmitButton>
            </form>

            <div className="mt-5">
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-ink/50">
                <CalendarOff size={13} aria-hidden="true" /> Próximos ({upcomingHolidays.length})
              </h3>
              {upcomingHolidays.length === 0 ? (
                <p className="rounded-xl border border-dashed border-ink/15 bg-mist/50 px-4 py-3 text-sm text-ink/55">Nenhum feriado futuro cadastrado.</p>
              ) : (
                <ul className="space-y-1.5" data-testid="holidays-list">
                  {upcomingHolidays.map((h) => (
                    <li key={h.id} className="flex items-center justify-between gap-2 rounded-xl border border-ink/8 px-3.5 py-2 text-sm">
                      <span>
                        <strong className="capitalize text-ink">{formatDateKeyLong(h.date)}</strong>
                        {h.name && <span className="text-ink/55"> — {h.name}</span>}
                      </span>
                      <form action={removeHolidayAction}>
                        <input type="hidden" name="id" value={h.id} />
                        <SubmitButton pendingLabel="…" variant="ghost" size="sm" className="px-2 text-red-700" confirm="Remover este feriado?">
                          <Trash2 size={14} aria-hidden="true" />
                        </SubmitButton>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
              {pastHolidays.length > 0 && (
                <details className="mt-3">
                  <summary className="text-xs font-bold text-ink/45">Feriados passados ({pastHolidays.length})</summary>
                  <ul className="mt-2 space-y-1 text-xs text-ink/45">
                    {pastHolidays.slice(-8).reverse().map((h) => (
                      <li key={h.id}>{h.date} — {h.name || 'Feriado'}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
