import Link from 'next/link';
import {
  ArrowLeft,
  BadgePercent,
  Building2,
  CheckCircle2,
  Clock,
  Crown,
  Layers,
  Save,
  ShieldCheck,
  Sparkles,
  Timer,
} from 'lucide-react';
import { SubmitButton } from '@/components/SubmitButton';
import { Badge, Notice, PageHeader, SectionCard, Stat, cn } from '@/components/ui';
import { FEATURE_LABELS } from '@/lib/constants';
import { noticeParams } from '@/lib/errors';
import { centsToInput, formatBRL } from '@/lib/format';
import { requirePlatformAdminPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import type { FeatureKey, Plan } from '@/lib/types';
import { updatePlanAction } from './actions';

export const metadata = { title: 'Admin · Planos e preços' };

const FEATURE_KEYS: FeatureKey[] = ['finance', 'inventory', 'club', 'crm'];

function trialText(days: number): string {
  if (days <= 0) return 'Sem teste grátis';
  if (days % 30 === 0 && days >= 30) {
    const months = days / 30;
    return `${months} ${months === 1 ? 'mês' : 'meses'} de teste`;
  }
  return `${days} ${days === 1 ? 'dia' : 'dias'} de teste`;
}

export default async function AdminPlanosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePlatformAdminPage();
  const sp = await searchParams;
  const { error, ok } = noticeParams(sp);
  const supabase = await createClient();

  const [{ data: plansData }, { data: estsData }, { data: subsData }] = await Promise.all([
    supabase
      .from('plans')
      .select('id,slug,name,description,price_cents,trial_days,grace_days,features,is_active,sort_order')
      .order('sort_order')
      .order('price_cents'),
    supabase.from('establishments').select('plan_id').limit(5000),
    supabase.from('subscriptions').select('plan_id,status').limit(5000),
  ]);

  const plans = (plansData ?? []) as Plan[];
  const estCount = new Map<string, number>();
  for (const e of (estsData ?? []) as Array<{ plan_id: string }>) {
    estCount.set(e.plan_id, (estCount.get(e.plan_id) ?? 0) + 1);
  }
  const subCount = new Map<string, number>();
  for (const s of (subsData ?? []) as Array<{ plan_id: string; status: string }>) {
    if (s.status === 'canceled') continue;
    subCount.set(s.plan_id, (subCount.get(s.plan_id) ?? 0) + 1);
  }

  const activePlans = plans.filter((p) => p.is_active);
  const lowestPrice = activePlans.length > 0 ? Math.min(...activePlans.map((p) => p.price_cents)) : 0;
  const trialSet = new Set(activePlans.map((p) => p.trial_days));
  const graceSet = new Set(activePlans.map((p) => p.grace_days));
  const trialSummary = trialSet.size === 1 ? trialText(Array.from(trialSet)[0]) : 'Variável por plano';
  const graceSummary = graceSet.size === 1 ? `${Array.from(graceSet)[0]} dias` : 'Variável por plano';

  return (
    <div data-testid="admin-planos-page">
      <Link href="/admin" className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-ink/55 hover:text-ink">
        <ArrowLeft size={14} aria-hidden="true" /> Voltar para estabelecimentos
      </Link>

      <PageHeader
        eyebrow="Administração da plataforma"
        title="Planos, preços e condições"
        subtitle="Edite nome, descrição, preço, duração do teste gratuito, dias de tolerância e recursos incluídos em cada plano. As alterações são validadas e aplicadas no servidor, sem precisar publicar novos aplicativos."
      />

      <Notice error={error} ok={ok} className="mb-5" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Planos cadastrados" value={plans.length} hint={`${activePlans.length} ativo(s) para novas contratações`} tone="plum" />
        <Stat label="Preço inicial" value={formatBRL(lowestPrice)} hint="Menor mensalidade entre os planos ativos" tone="sage" />
        <Stat label="Teste gratuito" value={trialSummary} hint="Concedido uma única vez por CPF/CNPJ" />
        <Stat label="Tolerância após vencer" value={graceSummary} hint="Depois dela, o acesso é bloqueado sem apagar dados" tone="copper" />
      </div>

      <div className="mt-6 grid gap-5 xl:grid-cols-2">
        {plans.map((plan) => {
          const isPremiumLike = FEATURE_KEYS.some((k) => Boolean(plan.features?.[k]));
          return (
            <section
              key={plan.id}
              className={cn('card overflow-hidden', plan.is_active ? 'border-ink/8' : 'opacity-80')}
              data-testid={`admin-plan-${plan.slug}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/6 bg-mist/40 px-5 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-xl font-semibold text-ink">{plan.name}</h2>
                    <span className="rounded-md bg-ink/6 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-ink/50">{plan.slug}</span>
                    {plan.is_active ? <Badge tone="sage">Ativo</Badge> : <Badge tone="neutral">Inativo</Badge>}
                    {isPremiumLike && <Badge tone="gold"><Crown size={11} aria-hidden="true" /> Premium</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-ink/55">
                    {formatBRL(plan.price_cents)}/mês · {trialText(plan.trial_days)} · tolerância de {plan.grace_days} dia(s)
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-ink/45">
                    <span className="inline-flex items-center gap-1">
                      <Building2 size={11} aria-hidden="true" /> {estCount.get(plan.id) ?? 0} estabelecimento(s)
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck size={11} aria-hidden="true" /> {subCount.get(plan.id) ?? 0} assinatura(s) não cancelada(s)
                    </span>
                  </p>
                </div>
              </div>

              <form action={updatePlanAction} className="space-y-4 p-5" data-testid={`plan-form-${plan.slug}`}>
                <input type="hidden" name="id" value={plan.id} />
                <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
                  <div>
                    <label htmlFor={`p-name-${plan.id}`} className="label">Nome do plano *</label>
                    <input id={`p-name-${plan.id}`} name="name" className="input" defaultValue={plan.name} required minLength={2} maxLength={60} />
                  </div>
                  <div>
                    <label htmlFor={`p-price-${plan.id}`} className="label">Preço mensal (R$) *</label>
                    <input id={`p-price-${plan.id}`} name="price" inputMode="decimal" className="input" defaultValue={centsToInput(plan.price_cents)} required />
                  </div>
                </div>

                <div>
                  <label htmlFor={`p-desc-${plan.id}`} className="label">Descrição comercial</label>
                  <textarea
                    id={`p-desc-${plan.id}`}
                    name="description"
                    rows={2}
                    className="input resize-none"
                    defaultValue={plan.description}
                    maxLength={400}
                  />
                  <p className="hint">Aparece na landing page, no cadastro e na tela de assinatura do estabelecimento.</p>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label htmlFor={`p-trial-${plan.id}`} className="label">Teste grátis (dias)</label>
                    <input
                      id={`p-trial-${plan.id}`}
                      name="trial_days"
                      type="number"
                      min={0}
                      max={365}
                      className="input"
                      defaultValue={plan.trial_days}
                      required
                    />
                    <p className="hint">Ex.: 90 = 3 meses.</p>
                  </div>
                  <div>
                    <label htmlFor={`p-grace-${plan.id}`} className="label">Tolerância (dias)</label>
                    <input
                      id={`p-grace-${plan.id}`}
                      name="grace_days"
                      type="number"
                      min={0}
                      max={30}
                      className="input"
                      defaultValue={plan.grace_days}
                      required
                    />
                    <p className="hint">Após vencer, prazo antes do bloqueio.</p>
                  </div>
                  <div>
                    <label htmlFor={`p-order-${plan.id}`} className="label">Ordem de exibição</label>
                    <input
                      id={`p-order-${plan.id}`}
                      name="sort_order"
                      type="number"
                      min={0}
                      max={999}
                      className="input"
                      defaultValue={plan.sort_order}
                      required
                    />
                  </div>
                </div>

                <fieldset>
                  <legend className="label">Recursos incluídos (módulos Premium)</legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {FEATURE_KEYS.map((key) => (
                      <label
                        key={key}
                        className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-ink/8 bg-white px-3 py-2.5 text-xs transition hover:border-plum/30"
                      >
                        <input
                          type="checkbox"
                          name={`feature_${key}`}
                          defaultChecked={Boolean(plan.features?.[key])}
                          className="mt-0.5 h-4 w-4 accent-[var(--color-plum)]"
                          data-testid={`plan-feature-${plan.slug}-${key}`}
                        />
                        <span>
                          <span className="block font-bold text-ink/80">{FEATURE_LABELS[key].name}</span>
                          <span className="mt-0.5 block leading-relaxed text-ink/50">{FEATURE_LABELS[key].description}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                  <p className="hint">Os recursos marcados ficam liberados imediatamente para os estabelecimentos neste plano (respeitando bloqueios por pagamento).</p>
                </fieldset>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink/6 pt-4">
                  <label className="flex items-center gap-2 text-sm font-semibold text-ink/70">
                    <input
                      type="checkbox"
                      name="is_active"
                      defaultChecked={plan.is_active}
                      className="h-4 w-4 accent-[var(--color-plum)]"
                      data-testid={`plan-active-${plan.slug}`}
                    />
                    Plano disponível para novas contratações
                  </label>
                  <SubmitButton pendingLabel="Salvando…" size="sm" data-testid={`plan-submit-${plan.slug}`}>
                    <Save size={14} aria-hidden="true" /> Salvar plano
                  </SubmitButton>
                </div>
              </form>
            </section>
          );
        })}
      </div>

      <SectionCard title="Como as configurações são aplicadas" className="mt-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-[13px] leading-relaxed text-ink/60">
          <div className="rounded-2xl bg-mist/60 p-4">
            <BadgePercent size={18} className="mb-2 text-plum" aria-hidden="true" />
            <p className="font-bold text-ink">Preço</p>
            <p className="mt-1">Vale para as próximas faturas geradas. Faturas já emitidas mantêm o valor da época em que foram criadas.</p>
          </div>
          <div className="rounded-2xl bg-mist/60 p-4">
            <Timer size={18} className="mb-2 text-plum" aria-hidden="true" />
            <p className="font-bold text-ink">Teste gratuito</p>
            <p className="mt-1">
              O novo prazo vale para novos cadastros. Testes já iniciados continuam com a data de término registrada no backend, e o
              teste é único por CPF/CNPJ.
            </p>
          </div>
          <div className="rounded-2xl bg-mist/60 p-4">
            <Clock size={18} className="mb-2 text-plum" aria-hidden="true" />
            <p className="font-bold text-ink">Tolerância</p>
            <p className="mt-1">
              É copiada para a assinatura quando o estabelecimento escolhe ou troca de plano. Em atraso, o acesso continua liberado
              até o fim da tolerância; depois disso, é bloqueado sem apagar dados.
            </p>
          </div>
          <div className="rounded-2xl bg-mist/60 p-4">
            <Sparkles size={18} className="mb-2 text-plum" aria-hidden="true" />
            <p className="font-bold text-ink">Recursos</p>
            <p className="mt-1">
              Controlam o acesso aos módulos Premium no servidor e no banco (RLS). O menu do painel mostra um selo “Premium” nos
              recursos não incluídos.
            </p>
          </div>
        </div>
        <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-ink/45">
          <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-sage" aria-hidden="true" />
          Todas as alterações exigem autenticação de administrador da plataforma, são validadas no servidor e permitidas por políticas
          de RLS específicas (<code className="font-mono">plans_admin_write</code>).
        </p>
      </SectionCard>
    </div>
  );
}
