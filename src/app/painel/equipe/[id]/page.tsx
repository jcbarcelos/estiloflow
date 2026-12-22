import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  Ban,
  CalendarClock,
  Clock,
  KeyRound,
  Mail,
  Plus,
  Save,
  Trash2,
  UserRound,
} from 'lucide-react';
import { SubmitButton } from '@/components/SubmitButton';
import { Avatar, Badge, EmptyState, Notice, PageHeader, SectionCard, cn } from '@/components/ui';
import { noticeParams } from '@/lib/errors';
import { WEEKDAY_LABEL, formatDateKey, formatDateTimeFull, formatTime, todayKey } from '@/lib/datetime';
import { fullName, maskPhoneInput } from '@/lib/format';
import { requireOwnerPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/validation';
import {
  addBlockAction,
  addShiftAction,
  deleteProfessionalAction,
  removeBlockAction,
  removeShiftAction,
  saveProfessionalServicesAction,
  sendInviteAction,
  updateProfessionalAction,
} from '../actions';

export const metadata = { title: 'Profissional' };

export default async function ProfissionalDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { estId } = await requireOwnerPage();
  if (!isUuid(id)) notFound();
  const { error, ok } = noticeParams(sp);
  const supabase = await createClient();

  const { data: prof } = await supabase
    .from('professionals')
    .select('id,first_name,last_name,email,whatsapp,bio,photo_url,color,active,user_id,sort_order')
    .eq('id', id)
    .eq('establishment_id', estId)
    .maybeSingle();
  if (!prof) notFound();

  const [
    { data: servicesData },
    { data: linksData },
    { data: shiftsData },
    { data: blocksData },
    { data: hoursData },
    { data: estData },
  ] = await Promise.all([
    supabase.from('services').select('id,name,duration_minutes,price_cents,active').eq('establishment_id', estId).order('sort_order').order('name'),
    supabase.from('professional_services').select('service_id').eq('establishment_id', estId).eq('professional_id', id),
    supabase.from('professional_shifts').select('id,weekday,starts_at,ends_at,break_start,break_end').eq('establishment_id', estId).eq('professional_id', id).order('weekday').order('starts_at'),
    supabase.from('schedule_blocks').select('id,starts_at,ends_at,reason').eq('establishment_id', estId).eq('professional_id', id).gte('ends_at', new Date().toISOString()).order('starts_at'),
    supabase.from('business_hours').select('weekday,opens_at,closes_at').eq('establishment_id', estId).order('weekday').order('opens_at'),
    supabase.from('establishments').select('timezone').eq('id', estId).single(),
  ]);

  const services = (servicesData ?? []) as Array<{ id: string; name: string; duration_minutes: number; price_cents: number; active: boolean }>;
  const enabled = new Set(((linksData ?? []) as Array<{ service_id: string }>).map((l) => l.service_id));
  const shifts = (shiftsData ?? []) as Array<{ id: string; weekday: number; starts_at: string; ends_at: string; break_start: string | null; break_end: string | null }>;
  const blocks = (blocksData ?? []) as Array<{ id: string; starts_at: string; ends_at: string; reason: string }>;
  const hours = (hoursData ?? []) as Array<{ weekday: number; opens_at: string; closes_at: string }>;
  const tz: string = (estData?.timezone as string | undefined) ?? 'America/Sao_Paulo';
  const today = todayKey(tz);
  const name = fullName(prof.first_name, prof.last_name);

  const hoursByDay = new Map<number, string[]>();
  for (const h of hours) {
    const list = hoursByDay.get(h.weekday) ?? [];
    list.push(`${h.opens_at.slice(0, 5)}–${h.closes_at.slice(0, 5)}`);
    hoursByDay.set(h.weekday, list);
  }

  return (
    <div data-testid="professional-detail-page">
      <Link href="/painel/equipe" className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-ink/55 hover:text-ink">
        <ArrowLeft size={14} aria-hidden="true" /> Voltar para a equipe
      </Link>

      <PageHeader
        eyebrow="Equipe · profissional"
        title={name}
        subtitle={
          <>
            {prof.email}
            {prof.whatsapp ? ` · ${prof.whatsapp}` : ''} · cadastrado neste estabelecimento
          </>
        }
        actions={
          <form action={deleteProfessionalAction}>
            <input type="hidden" name="id" value={prof.id} />
            <SubmitButton
              variant="ghost"
              size="sm"
              className="text-red-700"
              confirm={`Excluir ${name}? Se houver agendamentos no histórico, desative o profissional em vez de excluir.`}
            >
              <Trash2 size={14} aria-hidden="true" /> Excluir profissional
            </SubmitButton>
          </form>
        }
      />

      <Notice error={error} ok={ok} className="mb-5" />

      <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
        {/* Dados do profissional */}
        <SectionCard title="Dados do profissional" description="Nome, contato, bio e cor usados na página pública e na agenda.">
          <form action={updateProfessionalAction} className="space-y-4" data-testid="professional-edit-form">
            <input type="hidden" name="id" value={prof.id} />
            <div className="flex items-center gap-3">
              <Avatar name={name} src={prof.photo_url} size={56} />
              <div className="text-xs leading-relaxed text-ink/50">
                <p className="font-bold text-ink/70">Foto de perfil</p>
                <p>O próprio profissional pode trocar a foto e a bio no modo profissional.</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ed-first" className="label">Nome *</label>
                <input id="ed-first" name="first_name" className="input" defaultValue={prof.first_name} required minLength={2} maxLength={60} />
              </div>
              <div>
                <label htmlFor="ed-last" className="label">Sobrenome</label>
                <input id="ed-last" name="last_name" className="input" defaultValue={prof.last_name} maxLength={60} />
              </div>
            </div>
            <div>
              <label htmlFor="ed-email" className="label">E-mail *</label>
              <input id="ed-email" name="email" type="email" className="input" defaultValue={prof.email} required />
              <p className="hint">Alterar o e-mail não muda o login já criado; para trocar o acesso, envie um novo convite após remover o vínculo.</p>
            </div>
            <div className="grid grid-cols-[1fr_96px] gap-3">
              <div>
                <label htmlFor="ed-whats" className="label">WhatsApp</label>
                <input id="ed-whats" name="whatsapp" type="tel" inputMode="tel" className="input" defaultValue={maskPhoneInput(prof.whatsapp ?? '')} />
              </div>
              <div>
                <label htmlFor="ed-color" className="label">Cor</label>
                <input id="ed-color" name="color" type="color" defaultValue={prof.color} className="h-[42px] w-full cursor-pointer rounded-xl border border-ink/12 bg-white p-1" />
              </div>
            </div>
            <div>
              <label htmlFor="ed-bio" className="label">Bio</label>
              <textarea id="ed-bio" name="bio" rows={3} className="input resize-none" defaultValue={prof.bio} maxLength={600} />
            </div>
            <label className="flex items-center gap-2 text-sm font-semibold text-ink/70">
              <input type="checkbox" name="active" defaultChecked={prof.active} className="h-4 w-4 accent-[var(--color-plum)]" />
              Profissional ativo (aparece na página pública e aceita agendamentos)
            </label>
            <SubmitButton pendingLabel="Salvando…" data-testid="professional-edit-submit">
              <Save size={15} aria-hidden="true" /> Salvar dados
            </SubmitButton>
          </form>
        </SectionCard>

        {/* Acesso / convite */}
        <SectionCard
          title="Acesso do profissional"
          description="O profissional entra em /entrar com o próprio e-mail e senha e cai no modo profissional."
        >
          {prof.user_id ? (
            <div className="flex items-start gap-3 rounded-2xl border border-sage/25 bg-sage/8 px-4 py-3.5 text-sm text-ink/70">
              <KeyRound size={18} className="mt-0.5 shrink-0 text-sage" aria-hidden="true" />
              <div>
                <p className="font-bold text-ink">Acesso ativo</p>
                <p className="mt-0.5 text-[13px] leading-relaxed">
                  Este profissional já confirmou o e-mail e pode entrar no modo profissional para ver a própria agenda, a fila,
                  editar o perfil e criar marcações.
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-900">
                <Mail size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-bold">Convite ainda não aceito</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed">
                    Enviamos um link de convite para <strong>{prof.email}</strong>. Ao abrir, o profissional confirma o e-mail e cria a
                    própria senha. O convite anterior é invalidado quando um novo é enviado.
                  </p>
                </div>
              </div>
              <form action={sendInviteAction} className="mt-4">
                <input type="hidden" name="professional_id" value={prof.id} />
                <SubmitButton pendingLabel="Enviando convite…" disabled={!prof.active} data-testid="send-invite">
                  <Mail size={15} aria-hidden="true" /> Enviar convite por e-mail
                </SubmitButton>
                {!prof.active && <p className="hint">Ative o profissional para poder enviar o convite.</p>}
              </form>
              <p className="mt-3 text-xs leading-relaxed text-ink/45">
                Em desenvolvimento, o e-mail com o link do convite fica disponível em <strong>/dev/emails</strong>.
              </p>
            </>
          )}

          <div className="mt-5 border-t border-ink/6 pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink/45">Resumo da agenda</h3>
            <div className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
              <div className="rounded-xl bg-mist px-3.5 py-3">
                <p className="text-xs text-ink/50">Serviços habilitados</p>
                <p className="mt-0.5 text-lg font-extrabold text-ink">{enabled.size}</p>
              </div>
              <div className="rounded-xl bg-mist px-3.5 py-3">
                <p className="text-xs text-ink/50">Dias com turno</p>
                <p className="mt-0.5 text-lg font-extrabold text-ink">{new Set(shifts.map((s) => s.weekday)).size}</p>
              </div>
            </div>
          </div>
        </SectionCard>

        {/* Serviços habilitados */}
        <SectionCard
          title="Serviços habilitados"
          description="O profissional só recebe agendamentos dos serviços marcados abaixo. Se nenhum serviço estiver habilitado, ele não aparece no agendamento online."
        >
          {services.length === 0 ? (
            <EmptyState
              title="Nenhum serviço cadastrado"
              description="Cadastre serviços primeiro em Serviços para poder habilitá-los aqui."
              action={<Link href="/painel/servicos" className="btn-primary btn-sm">Ir para Serviços</Link>}
            />
          ) : (
            <form action={saveProfessionalServicesAction} className="space-y-4" data-testid="professional-services-form">
              <input type="hidden" name="id" value={prof.id} />
              <ul className="grid gap-2 sm:grid-cols-2">
                {services.map((s) => (
                  <li key={s.id}>
                    <label
                      className={cn(
                        'flex cursor-pointer items-center gap-2.5 rounded-xl border border-ink/8 px-3.5 py-2.5 text-[13px] transition hover:border-plum/30',
                        !s.active && 'opacity-60',
                      )}
                    >
                      <input type="checkbox" name="service_ids" value={s.id} defaultChecked={enabled.has(s.id)} className="h-4 w-4 accent-[var(--color-plum)]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold text-ink">{s.name}</span>
                        <span className="text-xs text-ink/50">{s.duration_minutes} min{!s.active ? ' · inativo' : ''}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <SubmitButton pendingLabel="Salvando…" data-testid="professional-services-submit">
                <Save size={15} aria-hidden="true" /> Salvar serviços habilitados
              </SubmitButton>
            </form>
          )}
        </SectionCard>

        {/* Turnos */}
        <SectionCard
          title="Agenda semanal (turnos)"
          description="Os turnos precisam estar cobertos pelo horário de funcionamento do estabelecimento e não podem se sobrepor. Use o intervalo para pausas como almoço."
        >
          {shifts.length === 0 ? (
            <p className="rounded-xl border border-dashed border-ink/15 bg-mist/50 px-4 py-3 text-sm text-ink/55">
              Nenhum turno definido ainda. Sem turnos, este profissional não recebe horários.
            </p>
          ) : (
            <ul className="space-y-2" data-testid="shifts-list">
              {shifts.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/8 px-3.5 py-2.5 text-sm">
                  <div className="flex items-center gap-2.5">
                    <span className="w-[92px] shrink-0 text-xs font-extrabold uppercase tracking-wide text-plum">{WEEKDAY_LABEL[s.weekday]}</span>
                    <span className="font-bold tabular-nums text-ink">
                      {s.starts_at.slice(0, 5)}–{s.ends_at.slice(0, 5)}
                    </span>
                    {s.break_start && s.break_end && (
                      <span className="inline-flex items-center gap-1 text-xs text-ink/50">
                        <Clock size={12} aria-hidden="true" /> pausa {s.break_start.slice(0, 5)}–{s.break_end.slice(0, 5)}
                      </span>
                    )}
                  </div>
                  <form action={removeShiftAction}>
                    <input type="hidden" name="professional_id" value={prof.id} />
                    <input type="hidden" name="shift_id" value={s.id} />
                    <SubmitButton pendingLabel="…" variant="ghost" size="sm" confirm="Remover este turno?" className="px-2 text-red-700">
                      <Trash2 size={14} aria-hidden="true" />
                    </SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          )}

          <form action={addShiftAction} className="mt-4 space-y-3 rounded-2xl bg-mist/60 p-4" data-testid="shift-add-form">
            <input type="hidden" name="professional_id" value={prof.id} />
            <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-ink/50">
              <Plus size={13} aria-hidden="true" /> Adicionar turno
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="shift-weekday" className="label">Dia da semana *</label>
                <select id="shift-weekday" name="weekday" className="input" defaultValue={1} required>
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                    <option key={d} value={d}>
                      {WEEKDAY_LABEL[d]}{(hoursByDay.get(d) ?? []).length ? ` — funciona ${(hoursByDay.get(d) ?? []).join(', ')}` : ' — fechado'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="shift-start" className="label">Início *</label>
                <input id="shift-start" name="starts_at" type="time" className="input" defaultValue="09:00" required />
              </div>
              <div>
                <label htmlFor="shift-end" className="label">Fim *</label>
                <input id="shift-end" name="ends_at" type="time" className="input" defaultValue="18:00" required />
              </div>
              <div>
                <label htmlFor="shift-bs" className="label">Pausa — início</label>
                <input id="shift-bs" name="break_start" type="time" className="input" />
              </div>
              <div>
                <label htmlFor="shift-be" className="label">Pausa — fim</label>
                <input id="shift-be" name="break_end" type="time" className="input" />
              </div>
            </div>
            <SubmitButton pendingLabel="Adicionando…" size="sm" data-testid="shift-add-submit">
              <CalendarClock size={14} aria-hidden="true" /> Adicionar turno
            </SubmitButton>
          </form>
        </SectionCard>

        {/* Bloqueios */}
        <SectionCard
          title="Bloqueios de agenda"
          description="Férias, compromissos ou folgas pontuais. Os horários bloqueados deixam de aparecer para agendamento."
          className="xl:col-span-2"
        >
          <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
            <div>
              <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-ink/50">Próximos bloqueios</h3>
              {blocks.length === 0 ? (
                <p className="rounded-xl border border-dashed border-ink/15 bg-mist/50 px-4 py-3 text-sm text-ink/55">
                  Nenhum bloqueio futuro para este profissional.
                </p>
              ) : (
                <ul className="space-y-2" data-testid="blocks-list">
                  {blocks.map((b) => (
                    <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/8 px-3.5 py-2.5 text-sm">
                      <div className="flex items-start gap-2.5">
                        <Ban size={15} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
                        <div>
                          <p className="font-bold text-ink">
                            {formatDateTimeFull(b.starts_at, tz)} até {formatTime(b.ends_at, tz)}
                            {formatDateKey(b.ends_at.slice(0, 10)) !== formatDateKey(b.starts_at.slice(0, 10)) ? (
                              <span className="text-ink/50"> ({formatDateKey(b.ends_at.slice(0, 10))})</span>
                            ) : null}
                          </p>
                          {b.reason && <p className="text-xs text-ink/55">{b.reason}</p>}
                        </div>
                      </div>
                      <form action={removeBlockAction}>
                        <input type="hidden" name="professional_id" value={prof.id} />
                        <input type="hidden" name="block_id" value={b.id} />
                        <SubmitButton pendingLabel="…" variant="ghost" size="sm" confirm="Remover este bloqueio?" className="px-2 text-red-700">
                          <Trash2 size={14} aria-hidden="true" />
                        </SubmitButton>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <form action={addBlockAction} className="space-y-3 rounded-2xl bg-mist/60 p-4" data-testid="block-add-form">
              <input type="hidden" name="professional_id" value={prof.id} />
              <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-ink/50">
                <Plus size={13} aria-hidden="true" /> Adicionar bloqueio
              </p>
              <div>
                <label htmlFor="block-date" className="label">Data *</label>
                <input id="block-date" name="date" type="date" className="input" min={today} defaultValue={today} required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="block-start" className="label">Início *</label>
                  <input id="block-start" name="start_time" type="time" className="input" defaultValue="09:00" required />
                </div>
                <div>
                  <label htmlFor="block-end" className="label">Fim *</label>
                  <input id="block-end" name="end_time" type="time" className="input" defaultValue="18:00" required />
                </div>
              </div>
              <div>
                <label htmlFor="block-reason" className="label">Motivo</label>
                <input id="block-reason" name="reason" className="input" maxLength={200} placeholder="Ex.: folga, curso, consulta" />
              </div>
              <SubmitButton pendingLabel="Adicionando…" size="sm" data-testid="block-add-submit">
                <Ban size={14} aria-hidden="true" /> Bloquear horários
              </SubmitButton>
            </form>
          </div>
        </SectionCard>
      </div>

      <div className="mt-5 flex items-center gap-2 text-xs text-ink/45">
        <UserRound size={14} aria-hidden="true" />
        Prestador desde {formatDateKey(today)} · fuso {tz}
        {prof.user_id ? <Badge tone="sage">Acesso ativo</Badge> : <Badge tone="amber">Convite pendente</Badge>}
      </div>
    </div>
  );
}
