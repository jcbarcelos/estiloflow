import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CalendarDays, Crown, Save, Trash2, UserRound } from 'lucide-react';
import { SubmitButton } from '@/components/SubmitButton';
import { StatusBadge } from '@/components/AppointmentBits';
import { Badge, Notice, PageHeader, SectionCard, Stat, cn } from '@/components/ui';
import { noticeParams } from '@/lib/errors';
import { formatDateTime, formatDuration } from '@/lib/datetime';
import { formatBRL, maskPhoneInput } from '@/lib/format';
import { requireOwnerPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/validation';
import { deleteClientAction, updateClientAction } from '../actions';

export const metadata = { title: 'Ficha do cliente' };

interface ClientRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  birthdate: string | null;
  notes: string;
  tags: string[];
  accepts_marketing: boolean;
  profile_id: string | null;
  created_at: string;
}

interface ApptRow {
  id: string;
  starts_at: string;
  status: string;
  service_name: string;
  duration_minutes: number;
  price_cents: number;
  covered_by_club: boolean;
  professionals: { first_name: string; last_name: string } | null;
}

export default async function ClienteDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { estId, membership } = await requireOwnerPage();
  if (!isUuid(id)) notFound();
  const { error, ok } = noticeParams(sp);
  const supabase = await createClient();

  const [{ data: clientData }, { data: estData }] = await Promise.all([
    supabase
      .from('clients')
      .select('id,name,phone,email,birthdate,notes,tags,accepts_marketing,profile_id,created_at')
      .eq('id', id)
      .eq('establishment_id', estId)
      .maybeSingle(),
    supabase.from('establishments').select('timezone').eq('id', estId).single(),
  ]);
  if (!clientData) notFound();
  const client = clientData as ClientRow;
  const tz: string = (estData?.timezone as string | undefined) ?? 'America/Sao_Paulo';

  const [{ data: apptsData }, clubRes] = await Promise.all([
    supabase
      .from('appointments')
      .select('id,starts_at,status,service_name,duration_minutes,price_cents,covered_by_club,professionals(first_name,last_name)')
      .eq('establishment_id', estId)
      .eq('client_id', id)
      .order('starts_at', { ascending: false })
      .limit(60),
    membership.access.features.club
      ? supabase
          .from('client_club_subscriptions')
          .select('id,status,credits_remaining,current_period_end,club_plans(name,benefit_type)')
          .eq('establishment_id', estId)
          .eq('client_id', id)
          .in('status', ['active', 'overdue'])
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const appts = (apptsData ?? []) as unknown as ApptRow[];
  const completed = appts.filter((a) => a.status === 'completed');
  const canceled = appts.filter((a) => a.status === 'canceled');
  const noShow = appts.filter((a) => a.status === 'no_show');
  const totalSpent = completed.reduce((sum, a) => sum + (a.covered_by_club ? 0 : a.price_cents), 0);
  const lastCompleted = completed[0];

  const club = (clubRes.data ?? null) as unknown as {
    id: string;
    status: string;
    credits_remaining: number | null;
    current_period_end: string;
    club_plans: { name: string; benefit_type: string } | null;
  } | null;

  return (
    <div data-testid="client-detail-page">
      <Link href="/painel/clientes" className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-ink/55 hover:text-ink">
        <ArrowLeft size={14} aria-hidden="true" /> Voltar para clientes
      </Link>

      <PageHeader
        eyebrow="Cliente"
        title={client.name}
        subtitle={
          <>
            Cliente desde {formatDateTime(client.created_at, tz).replace(',', '')}
            {client.profile_id ? ' · possui conta de cliente vinculada' : ' · agendou sem conta'}
          </>
        }
        actions={
          <form action={deleteClientAction}>
            <input type="hidden" name="id" value={client.id} />
            <SubmitButton
              variant="ghost"
              size="sm"
              className="text-red-700"
              confirm={`Excluir o cliente "${client.name}"? Clientes com agendamentos no histórico não podem ser excluídos.`}
            >
              <Trash2 size={14} aria-hidden="true" /> Excluir cliente
            </SubmitButton>
          </form>
        }
      />

      <Notice error={error} ok={ok} className="mb-5" />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Agendamentos" value={appts.length} hint={`${completed.length} concluído(s)`} tone="plum" />
        <Stat
          label="Receita gerada"
          value={formatBRL(totalSpent)}
          hint={membership.access.features.finance ? 'Atendimentos concluídos fora do clube' : 'Disponível no plano Premium'}
          tone="sage"
        />
        <Stat label="Cancelou / faltou" value={canceled.length + noShow.length} hint={`${canceled.length} cancelamento(s) · ${noShow.length} ausência(s)`} />
        <Stat
          label="Último atendimento"
          value={lastCompleted ? formatDateTime(lastCompleted.starts_at, tz).split(' ').slice(0, 2).join(' ') : '—'}
          hint={lastCompleted ? lastCompleted.service_name : 'Nenhum atendimento concluído ainda'}
          tone="copper"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <div className="space-y-6">
          <SectionCard title="Dados do cliente" description="Estes dados são usados para contato, lembretes e segmentação no CRM.">
            <form action={updateClientAction} className="space-y-4" data-testid="client-edit-form">
              <input type="hidden" name="id" value={client.id} />
              <div>
                <label htmlFor="ed-cl-name" className="label">Nome completo *</label>
                <input id="ed-cl-name" name="name" className="input" defaultValue={client.name} required minLength={2} maxLength={120} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="ed-cl-phone" className="label">WhatsApp / telefone</label>
                  <input id="ed-cl-phone" name="phone" type="tel" inputMode="tel" className="input" defaultValue={maskPhoneInput(client.phone ?? '')} />
                </div>
                <div>
                  <label htmlFor="ed-cl-birth" className="label">Data de nascimento</label>
                  <input id="ed-cl-birth" name="birthdate" type="date" className="input" defaultValue={client.birthdate ?? ''} />
                </div>
              </div>
              <div>
                <label htmlFor="ed-cl-email" className="label">E-mail</label>
                <input id="ed-cl-email" name="email" type="email" className="input" defaultValue={client.email ?? ''} />
                <p className="hint">Informe telefone ou e-mail (pelo menos um).</p>
              </div>
              <div>
                <label htmlFor="ed-cl-tags" className="label">Etiquetas (separadas por vírgula)</label>
                <input id="ed-cl-tags" name="tags" className="input" defaultValue={client.tags.join(', ')} maxLength={200} />
              </div>
              <div>
                <label htmlFor="ed-cl-notes" className="label">Observações</label>
                <textarea id="ed-cl-notes" name="notes" rows={3} className="input resize-none" defaultValue={client.notes} maxLength={1000} />
              </div>
              <label className="flex items-start gap-2 text-sm text-ink/70">
                <input type="checkbox" name="accepts_marketing" defaultChecked={client.accepts_marketing} className="mt-0.5 h-4 w-4 accent-[var(--color-plum)]" />
                <span>Aceita receber comunicações e promoções por e-mail</span>
              </label>
              <SubmitButton pendingLabel="Salvando…" data-testid="client-edit-submit">
                <Save size={15} aria-hidden="true" /> Salvar alterações
              </SubmitButton>
            </form>
          </SectionCard>

          {club && (
            <SectionCard title="Clube de assinaturas" description="Assinatura ativa deste cliente no seu clube.">
              <div className="flex items-center gap-3 rounded-2xl border border-gold/30 bg-gold/10 px-4 py-3.5">
                <Crown size={20} className="shrink-0 text-[#8a6516]" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-extrabold text-ink">
                    {club.club_plans?.name ?? 'Plano do clube'}
                    <Badge tone={club.status === 'active' ? 'sage' : 'amber'}>{club.status === 'active' ? 'Ativa' : 'Em atraso'}</Badge>
                  </p>
                  <p className="mt-0.5 text-xs text-ink/55">
                    {club.club_plans?.benefit_type === 'unlimited'
                      ? 'Atendimentos ilimitados nos serviços cobertos'
                      : `${club.credits_remaining ?? 0} crédito(s) restante(s) no ciclo`}{' '}
                    · renova em {formatDateTime(`${club.current_period_end}T12:00:00Z`, 'UTC').split(' ').slice(0, 2).join(' ')}
                  </p>
                </div>
                <Link href="/painel/clube" className="btn-secondary btn-sm shrink-0">Gerenciar</Link>
              </div>
            </SectionCard>
          )}
        </div>

        <SectionCard title={`Histórico de agendamentos (${appts.length})`} description="Últimos 60 registros, do mais recente para o mais antigo.">
          {appts.length === 0 ? (
            <p className="rounded-xl border border-dashed border-ink/15 bg-mist/50 px-4 py-6 text-center text-sm text-ink/55">
              Este cliente ainda não possui agendamentos neste estabelecimento.
            </p>
          ) : (
            <ul className="space-y-2" data-testid="client-appointments-list">
              {appts.map((a) => (
                <li
                  key={a.id}
                  className={cn('flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/8 px-3.5 py-2.5 text-sm', a.status === 'canceled' && 'opacity-65')}
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <CalendarDays size={15} className="mt-0.5 shrink-0 text-plum" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate font-bold text-ink">{a.service_name}</p>
                      <p className="text-xs text-ink/50">
                        {formatDateTime(a.starts_at, tz).replace(',', '')} · {formatDuration(a.duration_minutes)} ·{' '}
                        {a.professionals ? `${a.professionals.first_name} ${a.professionals.last_name}`.trim() : 'Profissional'}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {a.covered_by_club ? (
                      <Badge tone="gold"><Crown size={11} aria-hidden="true" /> Clube</Badge>
                    ) : (
                      <span className="text-xs font-bold text-ink/60">{formatBRL(a.price_cents)}</span>
                    )}
                    <StatusBadge status={a.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 flex items-center gap-2 text-xs text-ink/45">
            <UserRound size={14} aria-hidden="true" />
            Para criar um novo agendamento, use a <Link href="/painel/agenda?novo=1" className="link">Agenda</Link>.
          </p>
        </SectionCard>
      </div>
    </div>
  );
}
