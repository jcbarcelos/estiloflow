import { ListOrdered, Phone, Timer, UserRound } from 'lucide-react';
import { PageHeader, EmptyState, Badge, SectionCard } from '@/components/ui';
import { QueueAddForm, QueueRowActions } from '@/components/fila/QueueForms';
import { requireOwnerPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { dayRangeUtc, formatTime, todayKey } from '@/lib/datetime';
import { fullName } from '@/lib/format';
import { formatPhone } from '@/lib/validation';

export const metadata = { title: 'Fila de espera' };

interface QueueEntry {
  id: string;
  client_name: string;
  client_phone: string | null;
  service_id: string | null;
  professional_id: string | null;
  status: string;
  notes: string;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

export default async function FilaPage() {
  const { estId, membership } = await requireOwnerPage();
  const supabase = await createClient();
  const { data: est } = await supabase.from('establishments').select('timezone').eq('id', estId).single();
  const tz: string = est?.timezone ?? 'America/Sao_Paulo';
  const today = todayKey(tz);
  const { startIso } = dayRangeUtc(today, tz);

  const [activeRes, finishedRes, servicesRes, profsRes] = await Promise.all([
    supabase
      .from('queue_entries')
      .select('id,client_name,client_phone,service_id,professional_id,status,notes,created_at,started_at,finished_at')
      .eq('establishment_id', estId)
      .in('status', ['waiting', 'in_service'])
      .order('created_at', { ascending: true }),
    supabase
      .from('queue_entries')
      .select('id,client_name,client_phone,service_id,professional_id,status,notes,created_at,started_at,finished_at')
      .eq('establishment_id', estId)
      .in('status', ['done', 'left'])
      .gte('created_at', startIso)
      .order('finished_at', { ascending: false })
      .limit(30),
    supabase.from('services').select('id,name').eq('establishment_id', estId).eq('active', true).order('sort_order').order('name'),
    supabase.from('professionals').select('id,first_name,last_name').eq('establishment_id', estId).eq('active', true).order('sort_order'),
  ]);

  const services = (servicesRes.data ?? []) as { id: string; name: string }[];
  const profs = (profsRes.data ?? []) as { id: string; first_name: string; last_name: string }[];
  const profMap = new Map(profs.map((p) => [p.id, fullName(p.first_name, p.last_name)]));
  const serviceMap = new Map(services.map((s) => [s.id, s.name]));

  const active = (activeRes.data ?? []) as QueueEntry[];
  const waiting = active.filter((e) => e.status === 'waiting');
  const inService = active.filter((e) => e.status === 'in_service');
  const finished = (finishedRes.data ?? []) as QueueEntry[];
  const allowEdit = membership.access.allowed;

  function renderEntry(entry: QueueEntry, position?: number) {
    return (
      <li key={entry.id} className="rounded-2xl border border-ink/8 bg-white p-4 shadow-soft" data-testid={`queue-entry-${entry.id}`}>
        <div className="flex flex-wrap items-start gap-3">
          {position !== undefined && (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-plum/10 font-display text-base font-bold text-plum">
              {position}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[15px] font-extrabold text-ink">{entry.client_name}</h3>
              {entry.status === 'waiting' && <Badge tone="amber">Aguardando</Badge>}
              {entry.status === 'in_service' && <Badge tone="plum">Em atendimento</Badge>}
              {entry.status === 'done' && <Badge tone="sage">Concluído</Badge>}
              {entry.status === 'left' && <Badge tone="neutral">Desistiu</Badge>}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink/55">
              {entry.client_phone && (
                <span className="inline-flex items-center gap-1">
                  <Phone size={12} aria-hidden="true" /> {formatPhone(entry.client_phone)}
                </span>
              )}
              {entry.service_id && serviceMap.has(entry.service_id) && <span>{serviceMap.get(entry.service_id)}</span>}
              <span className="inline-flex items-center gap-1">
                <UserRound size={12} aria-hidden="true" />
                {entry.professional_id ? profMap.get(entry.professional_id) ?? 'Profissional' : 'Sem preferência'}
              </span>
              <span className="inline-flex items-center gap-1">
                <Timer size={12} aria-hidden="true" /> chegou às {formatTime(entry.created_at, tz)}
              </span>
              {entry.finished_at && <span>finalizado às {formatTime(entry.finished_at, tz)}</span>}
            </div>
            {entry.notes && <p className="mt-2 rounded-xl bg-mist px-3 py-2 text-xs text-ink/60">{entry.notes}</p>}
          </div>
        </div>
        <div className="mt-3 border-t border-ink/6 pt-3">
          <QueueRowActions entryId={entry.id} status={entry.status} canDelete={membership.role === 'owner'} disabled={!allowEdit} />
        </div>
      </li>
    );
  }

  return (
    <div data-testid="queue-page">
      <PageHeader
        eyebrow="Ordem de chegada"
        title="Fila de espera"
        subtitle="Para quem chega sem horário marcado. Registre a chegada, chame o próximo, acompanhe quem está em atendimento e mantenha a ordem justa."
      />

      <SectionCard
        title="Adicionar pessoa à fila"
        description="O nome é obrigatório; telefone, serviço e profissional ajudam a organizar o atendimento."
        className="mb-6"
      >
        <QueueAddForm
          services={services}
          professionals={profs.map((p) => ({ id: p.id, name: fullName(p.first_name, p.last_name) }))}
          disabled={!allowEdit}
        />
      </SectionCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-[15px] font-bold text-ink">
              <ListOrdered size={17} className="text-plum" aria-hidden="true" /> Aguardando ({waiting.length})
            </h2>
          </div>
          {waiting.length === 0 ? (
            <EmptyState title="Ninguém na espera" description="Quando alguém chegar sem hora marcada, adicione acima para entrar na ordem de chegada." />
          ) : (
            <ol className="space-y-3">{waiting.map((e, i) => renderEntry(e, i + 1))}</ol>
          )}
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-[15px] font-bold text-ink">
              <Timer size={17} className="text-plum" aria-hidden="true" /> Em atendimento ({inService.length})
            </h2>
          </div>
          {inService.length === 0 ? (
            <EmptyState title="Nenhum atendimento em andamento" description="Ao chamar o próximo da fila, ele aparece aqui." />
          ) : (
            <ol className="space-y-3">{inService.map((e) => renderEntry(e))}</ol>
          )}
        </section>
      </div>

      <section className="mt-8">
        <h2 className="mb-3 text-[15px] font-bold text-ink">Finalizados hoje ({finished.length})</h2>
        {finished.length === 0 ? (
          <p className="text-sm text-ink/50">Nenhum atendimento de fila foi finalizado hoje.</p>
        ) : (
          <ol className="space-y-3">{finished.map((e) => renderEntry(e))}</ol>
        )}
      </section>
    </div>
  );
}
