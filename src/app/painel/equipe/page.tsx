import Link from 'next/link';
import { ArrowRight, CalendarClock, KeyRound, Plus, Scissors, UserRound, UserRoundPlus } from 'lucide-react';
import { SubmitButton } from '@/components/SubmitButton';
import { Avatar, EmptyState, Notice, PageHeader, SectionCard } from '@/components/ui';
import { noticeParams } from '@/lib/errors';
import { fullName } from '@/lib/format';
import { requireOwnerPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { createProfessionalAction } from './actions';

export const metadata = { title: 'Equipe' };

export default async function EquipePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { estId } = await requireOwnerPage();
  const sp = await searchParams;
  const { error, ok } = noticeParams(sp);
  const supabase = await createClient();

  const [{ data: profsData }, { data: shiftsData }, { data: linksData }] = await Promise.all([
    supabase
      .from('professionals')
      .select('id,first_name,last_name,email,whatsapp,bio,photo_url,color,active,user_id,sort_order')
      .eq('establishment_id', estId)
      .order('sort_order')
      .order('first_name'),
    supabase.from('professional_shifts').select('professional_id,weekday').eq('establishment_id', estId),
    supabase.from('professional_services').select('professional_id,service_id').eq('establishment_id', estId),
  ]);

  type Prof = {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    whatsapp: string | null;
    bio: string;
    photo_url: string | null;
    color: string;
    active: boolean;
    user_id: string | null;
    sort_order: number;
  };
  const profs = (profsData ?? []) as Prof[];
  const shiftCount = new Map<string, Set<number>>();
  for (const s of (shiftsData ?? []) as Array<{ professional_id: string; weekday: number }>) {
    const set = shiftCount.get(s.professional_id) ?? new Set<number>();
    set.add(s.weekday);
    shiftCount.set(s.professional_id, set);
  }
  const svcCount = new Map<string, number>();
  for (const l of (linksData ?? []) as Array<{ professional_id: string }>) {
    svcCount.set(l.professional_id, (svcCount.get(l.professional_id) ?? 0) + 1);
  }

  return (
    <div data-testid="equipe-page">
      <PageHeader
        eyebrow="Equipe"
        title="Profissionais"
        subtitle="Cadastre quem atende no seu estabelecimento, defina serviços habilitados, turnos, pausas e bloqueios. Cada profissional pode receber um convite para acessar o próprio modo profissional."
      />

      <Notice error={error} ok={ok} className="mb-4" />

      <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
        <SectionCard title="Novo profissional" description="Depois de cadastrar, você define serviços, turnos e envia o convite de acesso.">
          <form action={createProfessionalAction} className="space-y-4" data-testid="professional-create-form">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pf-first" className="label">Nome *</label>
                <input id="pf-first" name="first_name" className="input" required minLength={2} maxLength={60} placeholder="Ex.: Marina" />
              </div>
              <div>
                <label htmlFor="pf-last" className="label">Sobrenome</label>
                <input id="pf-last" name="last_name" className="input" maxLength={60} placeholder="Ex.: Souza" />
              </div>
            </div>
            <div>
              <label htmlFor="pf-email" className="label">E-mail *</label>
              <input id="pf-email" name="email" type="email" className="input" required placeholder="profissional@email.com" />
              <p className="hint">É para este e-mail que o convite de acesso será enviado.</p>
            </div>
            <div className="grid grid-cols-[1fr_96px] gap-3">
              <div>
                <label htmlFor="pf-whats" className="label">WhatsApp</label>
                <input id="pf-whats" name="whatsapp" type="tel" inputMode="tel" className="input" placeholder="(11) 98765-4321" />
              </div>
              <div>
                <label htmlFor="pf-color" className="label">Cor na agenda</label>
                <input id="pf-color" name="color" type="color" defaultValue="#5B2A4E" className="h-[42px] w-full cursor-pointer rounded-xl border border-ink/12 bg-white p-1" />
              </div>
            </div>
            <div>
              <label htmlFor="pf-bio" className="label">Bio (opcional)</label>
              <textarea id="pf-bio" name="bio" rows={2} className="input resize-none" maxLength={600} placeholder="Especialidades, experiência…" />
            </div>
            <SubmitButton pendingLabel="Cadastrando…" data-testid="professional-create-submit">
              <UserRoundPlus size={16} aria-hidden="true" /> Cadastrar profissional
            </SubmitButton>
          </form>
        </SectionCard>

        <section className="space-y-3">
          <h2 className="text-[15px] font-bold text-ink">
            Equipe cadastrada <span className="font-normal text-ink/45">({profs.length})</span>
          </h2>
          {profs.length === 0 ? (
            <EmptyState
              title="Nenhum profissional cadastrado"
              description="Cadastre o primeiro profissional ao lado. Sem profissionais com turnos não é possível gerar horários na agenda."
            />
          ) : (
            <ul className="space-y-3" data-testid="professionals-list">
              {profs.map((p) => {
                const days = Array.from(shiftCount.get(p.id) ?? []).sort();
                return (
                  <li key={p.id} className={`card p-4 sm:p-5 ${!p.active ? 'opacity-70' : ''}`} data-testid={`professional-item-${p.id}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <Avatar name={fullName(p.first_name, p.last_name)} src={p.photo_url} size={46} />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-extrabold text-ink">{fullName(p.first_name, p.last_name)}</h3>
                            {!p.active && <span className="badge bg-ink/6 text-ink/55">Inativo</span>}
                            {p.user_id ? (
                              <span className="badge bg-sage/15 text-[#335647]"><KeyRound size={11} aria-hidden="true" /> Acesso ativo</span>
                            ) : (
                              <span className="badge bg-amber-100 text-amber-800">Convite pendente</span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-ink/55">{p.email}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-bold text-ink/55">
                            <span className="inline-flex items-center gap-1 rounded-full bg-mist px-2.5 py-1">
                              <Scissors size={11} aria-hidden="true" /> {svcCount.get(p.id) ?? 0} serviço(s)
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-mist px-2.5 py-1">
                              <CalendarClock size={11} aria-hidden="true" />
                              {days.length === 0
                                ? 'Sem turnos'
                                : days.map((d) => ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][d]).join(', ')}
                            </span>
                          </div>
                        </div>
                      </div>
                      <Link href={`/painel/equipe/${p.id}`} className="btn-secondary btn-sm shrink-0">
                        Gerenciar <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="flex items-start gap-2 rounded-xl bg-mist px-4 py-3 text-xs leading-relaxed text-ink/55">
            <UserRound size={15} className="mt-0.5 shrink-0 text-plum" aria-hidden="true" />
            <span>
              O profissional só aparece na página pública e recebe agendamentos quando está <strong>ativo</strong>, com pelo menos um
              serviço habilitado e turnos cobrindo o horário de funcionamento do estabelecimento.
            </span>
          </p>
        </section>
      </div>
    </div>
  );
}
