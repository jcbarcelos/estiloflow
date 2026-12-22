import Link from 'next/link';
import {
  Cake,
  Mail,
  Megaphone,
  Send,
  Sparkles,
  Trash2,
  UserMinus,
  Users,
} from 'lucide-react';
import { SubmitButton } from '@/components/SubmitButton';
import { Badge, EmptyState, Notice, PageHeader, SectionCard, Stat, cn } from '@/components/ui';
import { SEGMENT_LABELS } from '@/lib/constants';
import { resolveSegment, type CampaignSegment } from '@/lib/campaigns';
import { noticeParams } from '@/lib/errors';
import { formatDateTime } from '@/lib/datetime';
import { requireOwnerPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { parseIntSafe } from '@/lib/validation';
import { createCampaignAction, deleteCampaignAction, sendCampaignAction } from './actions';

export const metadata = { title: 'CRM e campanhas' };

interface CampaignRow {
  id: string;
  name: string;
  subject: string;
  body: string;
  segment: string;
  segment_days: number;
  promo_code: string | null;
  status: 'draft' | 'sent' | 'failed';
  recipients_count: number;
  sent_at: string | null;
  created_at: string;
}

const SEG_KEYS: CampaignSegment[] = ['inactive', 'birthday', 'all'];

function monthName(tz: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: tz, month: 'long' }).format(new Date());
}

export default async function CrmPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { estId, membership } = await requireOwnerPage({ feature: 'crm' });
  const sp = await searchParams;
  const { error, ok } = noticeParams(sp);
  const seg: CampaignSegment = sp.seg === 'birthday' || sp.seg === 'all' ? sp.seg : 'inactive';
  const daysRaw = parseIntSafe(typeof sp.dias === 'string' ? sp.dias : '60', 60);
  const days = Math.min(3650, Math.max(1, daysRaw));
  const supabase = await createClient();

  const [{ data: estData }, inactive, birthday, all, { data: campaignsData }, { data: recipientsData }] = await Promise.all([
    supabase.from('establishments').select('name,timezone').eq('id', estId).single(),
    resolveSegment(estId, 'inactive', days, membership.establishment.timezone),
    resolveSegment(estId, 'birthday', days, membership.establishment.timezone),
    resolveSegment(estId, 'all', days, membership.establishment.timezone),
    supabase
      .from('crm_campaigns')
      .select('id,name,subject,body,segment,segment_days,promo_code,status,recipients_count,sent_at,created_at')
      .eq('establishment_id', estId)
      .order('created_at', { ascending: false })
      .limit(30),
    supabase
      .from('crm_campaign_recipients')
      .select('campaign_id,email,status,error')
      .eq('establishment_id', estId)
      .order('created_at', { ascending: false })
      .limit(400),
  ]);

  const tz: string = (estData?.timezone as string | undefined) ?? 'America/Sao_Paulo';
  const campaigns = (campaignsData ?? []) as CampaignRow[];
  const recipientsByCampaign = new Map<string, Array<{ email: string; status: string; error: string | null }>>();
  for (const r of (recipientsData ?? []) as Array<{ campaign_id: string; email: string; status: string; error: string | null }>) {
    const list = recipientsByCampaign.get(r.campaign_id) ?? [];
    if (list.length < 6) list.push(r);
    recipientsByCampaign.set(r.campaign_id, list);
  }

  const current = seg === 'inactive' ? inactive : seg === 'birthday' ? birthday : all;
  const maxInactiveDays = 3650;

  return (
    <div data-testid="crm-page">
      <PageHeader
        eyebrow="CRM · Premium"
        title="Relacionamento e campanhas"
        subtitle="Encontre clientes sumidos, parabenize aniversariantes e envie promoções por e-mail para quem aceita receber suas comunicações."
      />

      <Notice error={error} ok={ok} className="mb-5" />

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label="Clientes inativos"
          value={inactive.length}
          hint={`Sem agendamento nos últimos ${days} dias`}
          tone="copper"
        />
        <Stat
          label="Aniversariantes do mês"
          value={birthday.length}
          hint={`Nasceram em ${monthName(tz)}`}
          tone="plum"
        />
        <Stat
          label="Base de e-mail"
          value={all.length}
          hint="Com e-mail e aceite de marketing"
          tone="sage"
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
        {/* Nova campanha */}
        <SectionCard
          title="Nova campanha"
          description="Salve como rascunho e dispare quando quiser. O envio é feito por e-mail para clientes com aceite de marketing."
        >
          <form action={createCampaignAction} className="space-y-4" data-testid="campaign-create-form">
            <div>
              <label htmlFor="cp-name" className="label">Nome interno *</label>
              <input id="cp-name" name="name" className="input" required minLength={2} maxLength={120} placeholder="Ex.: Promoção de fim de ano" />
            </div>
            <div>
              <label htmlFor="cp-subject" className="label">Assunto do e-mail *</label>
              <input id="cp-subject" name="subject" className="input" required minLength={3} maxLength={160} placeholder="Ex.: 20% off no seu próximo corte ✂️" />
            </div>
            <div>
              <label htmlFor="cp-body" className="label">Mensagem *</label>
              <textarea
                id="cp-body"
                name="body"
                rows={5}
                className="input resize-none"
                required
                minLength={10}
                maxLength={5000}
                placeholder={'Olá! Temos uma novidade especial para você.\n\nAgende seu horário e aproveite o desconto exclusivo deste mês.'}
              />
              <p className="hint">Separe parágrafos com uma linha em branco. A saudação com o nome do cliente é automática.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="cp-segment" className="label">Público *</label>
                <select id="cp-segment" name="segment" className="input" defaultValue={seg}>
                  <option value="inactive">Clientes inativos</option>
                  <option value="birthday">Aniversariantes do mês</option>
                  <option value="all">Todos os clientes com e-mail</option>
                </select>
              </div>
              <div>
                <label htmlFor="cp-days" className="label">Inatividade (dias)</label>
                <input id="cp-days" name="segment_days" type="number" min={1} max={maxInactiveDays} defaultValue={days} className="input" />
                <p className="hint">Usado apenas para o segmento de inativos.</p>
              </div>
            </div>
            <div>
              <label htmlFor="cp-promo" className="label">Código promocional (opcional)</label>
              <input id="cp-promo" name="promo_code" className="input uppercase" maxLength={40} placeholder="Ex.: FIMDEANO20" />
            </div>
            <SubmitButton pendingLabel="Salvando rascunho…" variant="secondary" data-testid="campaign-create-submit">
              <Megaphone size={16} aria-hidden="true" /> Salvar rascunho
            </SubmitButton>
          </form>
          <p className="mt-4 rounded-xl bg-mist px-4 py-3 text-xs leading-relaxed text-ink/55">
            <strong>Privacidade:</strong> levamos apenas clientes com e-mail cadastrado e aceite de marketing. Cada e-mail
            inclui um link para o cliente deixar de receber suas comunicações.
          </p>
        </SectionCard>

        {/* Segmentos */}
        <SectionCard
          title="Quem está em cada segmento"
          description="Use os segmentos para decidir o público da sua próxima campanha."
          actions={
            seg === 'inactive' ? (
              <form method="get" className="flex items-center gap-1.5" data-testid="segment-days-form">
                <input type="hidden" name="seg" value="inactive" />
                <label htmlFor="seg-dias" className="text-xs font-semibold text-ink/50">Inativo há</label>
                <input id="seg-dias" name="dias" type="number" min={1} max={maxInactiveDays} defaultValue={days} className="input h-8 w-[74px] px-2 py-1 text-xs" />
                <span className="text-xs font-semibold text-ink/50">dias</span>
                <button type="submit" className="btn-secondary btn-sm h-8">Atualizar</button>
              </form>
            ) : undefined
          }
        >
          <nav className="mb-4 flex flex-wrap gap-1.5" aria-label="Segmentos">
            {SEG_KEYS.map((k) => {
              const count = k === 'inactive' ? inactive.length : k === 'birthday' ? birthday.length : all.length;
              return (
                <Link
                  key={k}
                  href={k === 'inactive' ? `/painel/crm?seg=inactive&dias=${days}` : `/painel/crm?seg=${k}`}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition',
                    seg === k ? 'bg-ink text-sand' : 'bg-mist text-ink/60 hover:text-ink',
                  )}
                  data-testid={`segment-tab-${k}`}
                >
                  {k === 'inactive' ? <UserMinus size={14} aria-hidden="true" /> : k === 'birthday' ? <Cake size={14} aria-hidden="true" /> : <Users size={14} aria-hidden="true" />}
                  {SEGMENT_LABELS[k]}
                  <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] font-extrabold', seg === k ? 'bg-white/15' : 'bg-white')}>{count}</span>
                </Link>
              );
            })}
          </nav>

          {current.length === 0 ? (
            <EmptyState
              title="Nenhum cliente neste segmento"
              description={
                seg === 'inactive'
                  ? `Todos os clientes com e-mail agendaram nos últimos ${days} dias (ou ainda não há clientes com e-mail e aceite).`
                  : seg === 'birthday'
                    ? 'Nenhum cliente com e-mail e aceite faz aniversário neste mês.'
                    : 'Cadastre clientes com e-mail e aceite de marketing para montar sua base.'
              }
            />
          ) : (
            <ul className="max-h-[420px] space-y-2 overflow-y-auto pr-1" data-testid="segment-clients-list">
              {current.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/8 px-3.5 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-ink">
                      <Link href={`/painel/clientes/${c.id}`} className="hover:underline">{c.name}</Link>
                    </p>
                    <p className="truncate text-xs text-ink/50">{c.email}</p>
                  </div>
                  <div className="shrink-0 text-right text-xs text-ink/50">
                    {seg === 'birthday' && c.birthdate ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-plum">
                        <Cake size={12} aria-hidden="true" /> {c.birthdate.slice(8, 10)}/{c.birthdate.slice(5, 7)}
                      </span>
                    ) : seg === 'inactive' ? (
                      c.last_visit_at ? (
                        <span>Último: {formatDateTime(c.last_visit_at, tz).split(' ').slice(0, 2).join(' ')}</span>
                      ) : (
                        <span>Sem agendamentos</span>
                      )
                    ) : (
                      <span>{c.birthdate ? `🎂 ${c.birthdate.slice(8, 10)}/${c.birthdate.slice(5, 7)}` : '—'}</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      {/* Campanhas */}
      <SectionCard
        title={`Campanhas (${campaigns.length})`}
        description="Rascunhos podem ser enviados ou excluídos. Campanhas enviadas ficam registradas com data e quantidade de destinatários."
        className="mt-6"
      >
        {campaigns.length === 0 ? (
          <EmptyState
            title="Nenhuma campanha criada"
            description="Crie sua primeira campanha ao lado para reengajar clientes inativos ou celebrar aniversariantes."
          />
        ) : (
          <ul className="space-y-3" data-testid="campaigns-list">
            {campaigns.map((c) => {
              const recips = recipientsByCampaign.get(c.id) ?? [];
              const statusTone = c.status === 'sent' ? 'sage' : c.status === 'failed' ? 'red' : 'neutral';
              const statusLabel = c.status === 'sent' ? 'Enviada' : c.status === 'failed' ? 'Falhou' : 'Rascunho';
              return (
                <li key={c.id} className="rounded-2xl border border-ink/8 p-4" data-testid={`campaign-item-${c.id}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-extrabold text-ink">{c.name}</h3>
                        <Badge tone={statusTone}>{statusLabel}</Badge>
                        {c.promo_code && <Badge tone="copper">Cupom {c.promo_code}</Badge>}
                      </div>
                      <p className="mt-1 text-xs text-ink/55">
                        <Mail size={11} className="mr-1 inline" aria-hidden="true" />
                        <strong className="font-semibold text-ink/65">{c.subject}</strong>
                      </p>
                      <p className="mt-1 text-[11px] text-ink/45">
                        {SEGMENT_LABELS[c.segment] ?? c.segment}
                        {c.segment === 'inactive' ? ` · ${c.segment_days} dias` : ''}
                        {c.status === 'sent' || c.status === 'failed'
                          ? ` · ${c.recipients_count} destinatário(s)${c.sent_at ? ` · ${formatDateTime(c.sent_at, tz).replace(',', '')}` : ''}`
                          : ` · criada em ${formatDateTime(c.created_at, tz).replace(',', '')}`}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {c.status !== 'sent' && (
                        <form action={sendCampaignAction}>
                          <input type="hidden" name="id" value={c.id} />
                          <SubmitButton
                            pendingLabel="Enviando…"
                            size="sm"
                            confirm={`Enviar a campanha "${c.name}" agora? O e-mail será disparado para todos os clientes elegíveis do segmento.`}
                            data-testid={`campaign-send-${c.id}`}
                          >
                            <Send size={13} aria-hidden="true" /> {c.status === 'failed' ? 'Tentar novamente' : 'Enviar agora'}
                          </SubmitButton>
                        </form>
                      )}
                      {c.status !== 'sent' && (
                        <form action={deleteCampaignAction}>
                          <input type="hidden" name="id" value={c.id} />
                          <SubmitButton pendingLabel="…" variant="ghost" size="sm" className="px-2 text-red-700" confirm={`Excluir o rascunho "${c.name}"?`}>
                            <Trash2 size={14} aria-hidden="true" />
                          </SubmitButton>
                        </form>
                      )}
                    </div>
                  </div>
                  {recips.length > 0 && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-xs font-bold text-ink/50">
                        Ver destinatários ({c.recipients_count})
                      </summary>
                      <ul className="mt-2 space-y-1 text-xs">
                        {recips.map((r, i) => (
                          <li key={`${r.email}-${i}`} className="flex items-center justify-between gap-2 rounded-lg bg-mist/70 px-3 py-1.5">
                            <span className="truncate text-ink/65">{r.email}</span>
                            <span className={r.status === 'sent' ? 'font-bold text-sage' : 'font-bold text-red-600'}>
                              {r.status === 'sent' ? 'Enviado' : 'Falhou'}
                            </span>
                          </li>
                        ))}
                      </ul>
                      {c.recipients_count > recips.length && (
                        <p className="mt-1 text-[11px] text-ink/40">Mostrando os {recips.length} primeiros destinatários registrados nesta visualização.</p>
                      )}
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-4 flex items-center gap-2 text-xs text-ink/45">
          <Sparkles size={14} className="text-plum" aria-hidden="true" />
          Em desenvolvimento, os e-mails enviados ficam disponíveis para inspeção em <Link href="/dev/emails" className="link">/dev/emails</Link>.
        </p>
      </SectionCard>
    </div>
  );
}
