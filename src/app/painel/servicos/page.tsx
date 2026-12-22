import { Clock, Pencil, Plus, Power, Scissors, Trash2 } from 'lucide-react';
import { SubmitButton } from '@/components/SubmitButton';
import { EmptyState, Notice, PageHeader, SectionCard, cn } from '@/components/ui';
import { noticeParams, okMessage } from '@/lib/errors';
import { formatDuration } from '@/lib/datetime';
import { centsToInput, formatBRL } from '@/lib/format';
import { requireOwnerPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { createServiceAction, deleteServiceAction, toggleServiceAction, updateServiceAction } from './actions';

export const metadata = { title: 'Serviços' };

export default async function ServicosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { estId } = await requireOwnerPage();
  const sp = await searchParams;
  const { error, ok } = noticeParams(sp);
  const supabase = await createClient();

  const [{ data: servicesData }, { data: linksData }] = await Promise.all([
    supabase
      .from('services')
      .select('id,name,description,duration_minutes,price_cents,active,sort_order')
      .eq('establishment_id', estId)
      .order('sort_order')
      .order('name'),
    supabase.from('professional_services').select('service_id,professional_id').eq('establishment_id', estId),
  ]);

  const services = (servicesData ?? []) as Array<{
    id: string;
    name: string;
    description: string;
    duration_minutes: number;
    price_cents: number;
    active: boolean;
    sort_order: number;
  }>;
  const links = (linksData ?? []) as Array<{ service_id: string; professional_id: string }>;
  const countByService = new Map<string, number>();
  for (const l of links) countByService.set(l.service_id, (countByService.get(l.service_id) ?? 0) + 1);
  const activeCount = services.filter((s) => s.active).length;

  return (
    <div data-testid="servicos-page">
      <PageHeader
        eyebrow="Catálogo"
        title="Serviços"
        subtitle="Cadastre o que você oferece, com duração e valor. A duração define o espaço ocupado na agenda e o valor é usado no financeiro quando o atendimento é concluído."
      />

      <Notice error={error} ok={ok} className="mb-4" />

      <div className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <SectionCard title="Novo serviço" description="O serviço fica disponível no agendamento online assim que você habilitar profissionais para ele.">
          <form action={createServiceAction} className="space-y-4" data-testid="service-create-form">
            <div>
              <label htmlFor="new-name" className="label">Nome do serviço *</label>
              <input id="new-name" name="name" className="input" required minLength={2} maxLength={120} placeholder="Ex.: Corte masculino" />
            </div>
            <div>
              <label htmlFor="new-desc" className="label">Descrição</label>
              <textarea id="new-desc" name="description" rows={2} className="input resize-none" maxLength={500} placeholder="Conte rapidamente o que está incluído." />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="new-dur" className="label">Duração (min) *</label>
                <input id="new-dur" name="duration_minutes" type="number" min={5} max={600} step={5} defaultValue={30} className="input" required />
              </div>
              <div>
                <label htmlFor="new-price" className="label">Valor (R$) *</label>
                <input id="new-price" name="price" inputMode="decimal" defaultValue="0,00" className="input" required placeholder="0,00" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="new-order" className="label">Ordem de exibição</label>
                <input id="new-order" name="sort_order" type="number" min={0} max={999} defaultValue={services.length + 1} className="input" />
              </div>
              <label className="flex items-end gap-2 pb-2.5 text-sm font-semibold text-ink/70">
                <input type="checkbox" name="active" defaultChecked className="h-4 w-4 accent-[var(--color-plum)]" />
                Serviço ativo
              </label>
            </div>
            <SubmitButton pendingLabel="Cadastrando…" data-testid="service-create-submit">
              <Plus size={16} aria-hidden="true" /> Cadastrar serviço
            </SubmitButton>
          </form>
        </SectionCard>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-bold text-ink">
              Serviços cadastrados <span className="font-normal text-ink/45">({services.length} · {activeCount} ativo(s))</span>
            </h2>
          </div>
          {services.length === 0 ? (
            <EmptyState
              title="Nenhum serviço cadastrado"
              description="Cadastre o primeiro serviço ao lado para começar a montar a sua agenda."
            />
          ) : (
            <ul className="space-y-3" data-testid="services-list">
              {services.map((s) => {
                const profCount = countByService.get(s.id) ?? 0;
                return (
                  <li key={s.id} className={cn('card overflow-hidden', !s.active && 'opacity-70')} data-testid={`service-item-${s.id}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-plum/8 text-plum">
                          <Scissors size={17} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-extrabold text-ink">{s.name}</h3>
                            {!s.active && <span className="badge bg-ink/6 text-ink/55">Inativo</span>}
                          </div>
                          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink/55">
                            <span className="inline-flex items-center gap-1">
                              <Clock size={12} aria-hidden="true" /> {formatDuration(s.duration_minutes)}
                            </span>
                            <span className="font-bold text-ink/70">{formatBRL(s.price_cents)}</span>
                            <span className={profCount === 0 ? 'font-semibold text-amber-700' : ''}>
                              {profCount === 0 ? 'Sem profissional habilitado' : `${profCount} profissional(is)`}
                            </span>
                          </p>
                          {s.description && <p className="mt-1.5 text-[13px] leading-relaxed text-ink/55">{s.description}</p>}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <form action={toggleServiceAction}>
                          <input type="hidden" name="id" value={s.id} />
                          <input type="hidden" name="active" value={s.active ? '0' : '1'} />
                          <SubmitButton pendingLabel="…" variant="ghost" size="sm" className="px-2.5" data-testid={`service-toggle-${s.id}`}>
                            <Power size={14} aria-hidden="true" /> {s.active ? 'Desativar' : 'Ativar'}
                          </SubmitButton>
                        </form>
                        <form action={deleteServiceAction}>
                          <input type="hidden" name="id" value={s.id} />
                          <SubmitButton
                            pendingLabel="…"
                            variant="ghost"
                            size="sm"
                            className="px-2.5 text-red-700"
                            confirm={`Excluir o serviço "${s.name}"? Se já existir histórico de agendamentos, desative-o em vez de excluir.`}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </SubmitButton>
                        </form>
                      </div>
                    </div>

                    <details className="group border-t border-ink/6">
                      <summary className="flex list-none items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-ink/55 transition hover:bg-mist/60 hover:text-ink sm:px-5">
                        <Pencil size={13} aria-hidden="true" /> Editar serviço
                      </summary>
                      <form action={updateServiceAction} className="grid gap-3 border-t border-ink/6 bg-mist/40 p-4 sm:grid-cols-2 sm:p-5">
                        <input type="hidden" name="id" value={s.id} />
                        <div className="sm:col-span-2">
                          <label className="label" htmlFor={`name-${s.id}`}>Nome *</label>
                          <input id={`name-${s.id}`} name="name" className="input" defaultValue={s.name} required minLength={2} maxLength={120} />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="label" htmlFor={`desc-${s.id}`}>Descrição</label>
                          <textarea id={`desc-${s.id}`} name="description" rows={2} className="input resize-none" defaultValue={s.description} maxLength={500} />
                        </div>
                        <div>
                          <label className="label" htmlFor={`dur-${s.id}`}>Duração (min) *</label>
                          <input id={`dur-${s.id}`} name="duration_minutes" type="number" min={5} max={600} step={5} className="input" defaultValue={s.duration_minutes} required />
                        </div>
                        <div>
                          <label className="label" htmlFor={`price-${s.id}`}>Valor (R$) *</label>
                          <input id={`price-${s.id}`} name="price" inputMode="decimal" className="input" defaultValue={centsToInput(s.price_cents)} required />
                        </div>
                        <div>
                          <label className="label" htmlFor={`order-${s.id}`}>Ordem</label>
                          <input id={`order-${s.id}`} name="sort_order" type="number" min={0} max={999} className="input" defaultValue={s.sort_order} />
                        </div>
                        <label className="flex items-end gap-2 pb-2.5 text-sm font-semibold text-ink/70">
                          <input type="checkbox" name="active" defaultChecked={s.active} className="h-4 w-4 accent-[var(--color-plum)]" />
                          Serviço ativo
                        </label>
                        <div className="sm:col-span-2">
                          <SubmitButton pendingLabel="Salvando…" size="sm">Salvar alterações</SubmitButton>
                        </div>
                      </form>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
      <p className="mt-6 text-xs leading-relaxed text-ink/45">
        Depois de cadastrar, habilite cada serviço aos profissionais em <strong>Equipe → profissional → Serviços habilitados</strong>.
        {ok ? ` ${okMessage(ok)}` : ''}
      </p>
    </div>
  );
}
