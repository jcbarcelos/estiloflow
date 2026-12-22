import Link from 'next/link';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  CreditCard,
  Globe,
  Palette,
  Scissors,
  Sparkles,
  UserCog,
} from 'lucide-react';
import { SubmitButton } from '@/components/SubmitButton';
import { Notice, PageHeader, SectionCard, cn } from '@/components/ui';
import { noticeParams } from '@/lib/errors';
import { requireOwnerPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { completeOnboardingAction } from '@/app/painel/configuracoes/actions';

export const metadata = { title: 'Guia de configuração' };

interface Step {
  key: string;
  title: string;
  description: string;
  href: string;
  cta: string;
  done: boolean;
  icon: typeof Palette;
}

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { estId } = await requireOwnerPage();
  const sp = await searchParams;
  const { error, ok } = noticeParams(sp);
  const supabase = await createClient();

  const [estRes, hours, services, profs, enabled, shifts, payments] = await Promise.all([
    supabase
      .from('establishments')
      .select('name,slug,logo_url,cover_url,description,address_city,address_street,phone,is_published,onboarding_completed_at')
      .eq('id', estId)
      .single(),
    supabase.from('business_hours').select('id', { count: 'exact', head: true }).eq('establishment_id', estId),
    supabase.from('services').select('id', { count: 'exact', head: true }).eq('establishment_id', estId).eq('active', true),
    supabase.from('professionals').select('id', { count: 'exact', head: true }).eq('establishment_id', estId).eq('active', true),
    supabase.from('professional_services').select('professional_id, professionals!inner(active)').eq('establishment_id', estId).eq('professionals.active', true),
    supabase.from('professional_shifts').select('professional_id').eq('establishment_id', estId),
    supabase.from('payment_methods').select('id', { count: 'exact', head: true }).eq('establishment_id', estId).eq('active', true),
  ]);

  const est = estRes.data;
  if (!est) return null;

  const enabledProfs = ((enabled.data ?? []) as Array<{ professional_id: string }>).map((r) => r.professional_id);
  const shiftProfs = new Set(((shifts.data ?? []) as Array<{ professional_id: string }>).map((r) => r.professional_id));
  const readyProfs = enabledProfs.filter((p) => shiftProfs.has(p)).length;
  const profReady = (profs.count ?? 0) > 0 && readyProfs > 0;

  const steps: Step[] = [
    {
      key: 'marca',
      title: 'Identidade visual',
      description: 'Envie o logotipo, a imagem de capa e escolha as cores que representam o seu negócio.',
      href: '/painel/configuracoes?aba=marca',
      cta: 'Personalizar',
      done: Boolean(est.logo_url) && Boolean(est.cover_url),
      icon: Palette,
    },
    {
      key: 'dados',
      title: 'Dados, contato e endereço',
      description: 'Informe descrição, endereço, redes sociais e formas de pagamento aceitas.',
      href: '/painel/configuracoes?aba=dados',
      cta: 'Completar dados',
      done: Boolean(est.description && est.address_street && est.address_city) && (payments.count ?? 0) > 0,
      icon: CreditCard,
    },
    {
      key: 'horarios',
      title: 'Horários de funcionamento',
      description: 'Defina os dias e períodos em que o estabelecimento atende, além das regras de agendamento.',
      href: '/painel/horarios',
      cta: 'Definir horários',
      done: (hours.count ?? 0) > 0,
      icon: Clock,
    },
    {
      key: 'servicos',
      title: 'Serviços',
      description: 'Cadastre cada serviço com duração e valor. A duração define o espaço ocupado na agenda.',
      href: '/painel/servicos',
      cta: 'Cadastrar serviços',
      done: (services.count ?? 0) > 0,
      icon: Scissors,
    },
    {
      key: 'equipe',
      title: 'Profissionais e agendas',
      description: 'Cadastre a equipe, habilite os serviços de cada um e defina os turnos de atendimento.',
      href: '/painel/equipe',
      cta: 'Montar equipe',
      done: profReady,
      icon: UserCog,
    },
    {
      key: 'publicacao',
      title: 'Publicar a página',
      description: 'Com tudo pronto, publique sua página e comece a receber agendamentos online 24 horas por dia.',
      href: '/painel/configuracoes?aba=publicacao',
      cta: 'Publicar',
      done: est.is_published,
      icon: Globe,
    },
  ];

  const doneCount = steps.filter((s) => s.done).length;
  const pct = Math.round((doneCount / steps.length) * 100);
  const firstPending = steps.find((s) => !s.done);

  return (
    <div data-testid="onboarding-page">
      <PageHeader
        eyebrow="Primeiros passos"
        title="Configure seu estabelecimento"
        subtitle="Siga os passos abaixo na ordem que preferir. Você pode voltar a este guia quando quiser — o progresso é salvo automaticamente conforme você cadastra cada item."
        actions={
          firstPending ? (
            <Link href={firstPending.href} className="btn-primary">
              Continuar: {firstPending.title} <ArrowRight size={15} aria-hidden="true" />
            </Link>
          ) : !est.is_published ? (
            <Link href="/painel/configuracoes?aba=publicacao" className="btn-primary">
              Publicar página <ArrowRight size={15} aria-hidden="true" />
            </Link>
          ) : (
            <span className="badge bg-sage/15 text-[#335647]">
              <Sparkles size={12} aria-hidden="true" /> Tudo configurado
            </span>
          )
        }
      />

      <Notice error={error} ok={ok} className="mb-5" />

      <div className="card mb-6 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold text-ink">Progresso da configuração</p>
          <p className="text-sm font-extrabold text-plum">
            {doneCount} de {steps.length} passos concluídos · {pct}%
          </p>
        </div>
        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-mist">
          <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: 'var(--t-primary)' }} />
        </div>
        <p className="mt-2.5 text-xs leading-relaxed text-ink/50">
          Enquanto o guia não é concluído, um lembrete aparece no topo do painel. Você pode marcá-lo como concluído a qualquer
          momento.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {steps.map((s, i) => (
          <article
            key={s.key}
            className={cn('card flex flex-col p-5', s.done && 'border-sage/30 bg-sage/[0.03]')}
            data-testid={`onboarding-step-${s.key}`}
            data-done={s.done ? '1' : '0'}
          >
            <div className="flex items-start gap-3">
              <span
                className={cn(
                  'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl',
                  s.done ? 'bg-sage/15 text-[#335647]' : 'bg-plum/8 text-plum',
                )}
              >
                {s.done ? <CheckCircle2 size={20} aria-hidden="true" /> : <s.icon size={20} aria-hidden="true" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-ink/40">
                  Passo {i + 1} {s.done && <span className="text-sage">· concluído</span>}
                </p>
                <h2 className="mt-0.5 text-[15px] font-bold text-ink">{s.title}</h2>
                <p className="mt-1 text-[13px] leading-relaxed text-ink/55">{s.description}</p>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between gap-2 pl-14">
              <span className="text-xs font-semibold text-ink/45">
                {s.done ? 'Tudo certo por aqui.' : s.key === 'equipe' && (profs.count ?? 0) > 0 && readyProfs === 0 ? 'Defina turnos e serviços para ao menos um profissional.' : 'Pendente'}
              </span>
              <Link href={s.href} className={cn('btn-sm', s.done ? 'btn-ghost' : 'btn-secondary')}>
                {s.done ? 'Revisar' : s.cta} <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </article>
        ))}
      </div>

      <SectionCard
        title="Tudo pronto?"
        description="Ao concluir o guia, o lembrete some do painel. Você pode continuar ajustando o que quiser depois."
        className="mt-6"
      >
        <div className="flex flex-wrap items-center gap-3">
          {est.onboarding_completed_at ? (
            <span className="badge bg-sage/15 text-[#335647]">
              <CheckCircle2 size={13} aria-hidden="true" /> Guia concluído
            </span>
          ) : (
            <form action={completeOnboardingAction}>
              <SubmitButton pendingLabel="Concluindo…" data-testid="onboarding-complete">
                <Sparkles size={15} aria-hidden="true" /> Concluir guia de configuração
              </SubmitButton>
            </form>
          )}
          {!est.is_published && (
            <Link href="/painel/configuracoes?aba=publicacao" className="btn-secondary">
              <Globe size={15} aria-hidden="true" /> Ir para publicação
            </Link>
          )}
          <Link href="/painel/agenda" className="btn-ghost">
            <CalendarClock size={15} aria-hidden="true" /> Ver agenda
          </Link>
        </div>
        {!est.is_published && (
          <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-ink/50">
            <Circle size={10} className="mt-1 shrink-0 text-copper" aria-hidden="true" />
            A publicação exige horários, ao menos um serviço ativo e um profissional ativo com turnos e serviços habilitados.
          </p>
        )}
      </SectionCard>
    </div>
  );
}
