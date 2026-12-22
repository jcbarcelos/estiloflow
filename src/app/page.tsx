import Link from 'next/link';
import type { Metadata } from 'next';
import {
  ArrowRight,
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  Clock,
  Crown,
  Gift,
  Instagram,
  ListOrdered,
  Package,
  Scissors,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Store,
  Users,
  Wallet,
} from 'lucide-react';
import { Brand, BrandMark, Badge } from '@/components/ui';
import { createAnonClient } from '@/lib/supabase/server';
import { ESSENCIAL_MARKETING_FEATURES, PREMIUM_EXTRA_FEATURES, FEATURE_LABELS } from '@/lib/constants';
import { formatBRL } from '@/lib/format';
import type { Plan } from '@/lib/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'EstiloFlow — Agenda online e gestão para barbearias, salões e manicures',
  description:
    'Página pública com agendamento online, agenda inteligente sem conflitos, fila de espera, clube de assinaturas, estoque, financeiro e CRM. Teste grátis por 3 meses no primeiro cadastro.',
};

const FALLBACK_PLANS: Plan[] = [
  {
    id: 'fallback-essencial',
    slug: 'essencial',
    name: 'Essencial',
    description: 'Tudo para digitalizar a agenda e receber clientes online.',
    price_cents: 4990,
    trial_days: 90,
    grace_days: 2,
    features: { finance: false, inventory: false, club: false, crm: false },
    is_active: true,
    sort_order: 1,
  },
  {
    id: 'fallback-premium',
    slug: 'premium',
    name: 'Premium',
    description: 'Gestão completa: financeiro, estoque, clube de assinaturas e CRM.',
    price_cents: 8990,
    trial_days: 90,
    grace_days: 2,
    features: { finance: true, inventory: true, club: true, crm: true },
    is_active: true,
    sort_order: 2,
  },
];

async function loadPlans(): Promise<Plan[]> {
  try {
    const supabase = createAnonClient();
    const { data } = await supabase
      .from('plans')
      .select('id,slug,name,description,price_cents,trial_days,grace_days,features,is_active,sort_order')
      .eq('is_active', true)
      .order('sort_order');
    if (data && data.length > 0) return data as Plan[];
  } catch {
    // ambiente sem Supabase: usa os planos de referência
  }
  return FALLBACK_PLANS;
}

function planFeatureList(plan: Plan): string[] {
  const list = [...ESSENCIAL_MARKETING_FEATURES];
  for (const key of Object.keys(FEATURE_LABELS) as (keyof typeof FEATURE_LABELS)[]) {
    if (plan.features?.[key]) list.push(FEATURE_LABELS[key].name);
  }
  if (!plan.features?.finance) list.push('Premium: financeiro, estoque, clube e CRM (opcional)');
  return list;
}

const FEATURES = [
  {
    icon: CalendarDays,
    title: 'Agenda inteligente, sem conflitos',
    text: 'Horários do estabelecimento, turnos, intervalos, folgas, feriados e bloqueios são respeitados. Dois clientes nunca conseguem o mesmo horário — o banco de dados impede.',
  },
  {
    icon: Store,
    title: 'Sua página pública com link próprio',
    text: 'Serviços, preços, equipe, horários, localização e redes sociais em uma página com as cores da sua marca para divulgar no Instagram e no WhatsApp.',
  },
  {
    icon: Clock,
    title: 'Agendamento online 24 horas',
    text: 'O cliente escolhe o serviço, o profissional e o melhor horário. Pode entrar na conta ou agendar sem cadastro. Você recebe tudo na agenda e por e-mail.',
  },
  {
    icon: ListOrdered,
    title: 'Fila de espera e ordem de chegada',
    text: 'Nem todo mundo marca hora. Organize quem chegou, chame o próximo, registre o atendimento em andamento e mantenha a fila visível para a equipe.',
  },
  {
    icon: Users,
    title: 'Modo profissional',
    text: 'Cada profissional confirma o e-mail, cria a própria senha e acessa apenas a sua agenda: edita o perfil, vê a fila e faz marcações quando precisar.',
  },
  {
    icon: Bell,
    title: 'Confirmação e lembretes por e-mail',
    text: 'O cliente recebe a confirmação com um link pessoal para confirmar presença, remarcar ou cancelar dentro do prazo configurado por você.',
  },
  {
    icon: Crown,
    title: 'Clube de assinaturas',
    text: 'Cobre uma mensalidade e ofereça cortes ilimitados ou uma quantidade fixa de atendimentos por mês. O sistema desconta os créditos e repõe ao cancelar.',
  },
  {
    icon: Wallet,
    title: 'Financeiro completo',
    text: 'Receita lançada automaticamente quando o atendimento é concluído, despesas por categoria, lucro, ticket médio e gráficos dos últimos meses.',
  },
  {
    icon: Package,
    title: 'Estoque de produtos',
    text: 'Pomadas, tintas, cafés e equipamentos com entradas, saídas, ajustes de inventário e alerta quando o saldo atinge o mínimo.',
  },
  {
    icon: Sparkles,
    title: 'CRM que traz o cliente de volta',
    text: 'Veja quem não volta há 60 dias, aniversariantes do mês e envie campanhas com cupom de desconto por e-mail em poucos cliques.',
  },
  {
    icon: BarChart3,
    title: 'Relatórios que ajudam a decidir',
    text: 'Serviços mais realizados, profissionais que mais atendem, taxa de retorno e evolução do faturamento em uma visão simples.',
  },
  {
    icon: Smartphone,
    title: 'Web e PWA: sem instalar nada',
    text: 'Funciona em qualquer navegador, celular ou computador. Dono e equipe podem instalar o EstiloFlow na tela inicial e usar como aplicativo.',
  },
];

const STEPS = [
  { n: '01', title: 'Escolha o plano', text: 'Essencial ou Premium. No primeiro cadastro, o teste é grátis por 3 meses, sem cartão de crédito.' },
  { n: '02', title: 'Confirme seu e-mail', text: 'Preencha os dados do estabelecimento, receba um código no e-mail e já entre logado.' },
  { n: '03', title: 'Monte sua página', text: 'Adicione logo, capa, cores, serviços, equipe, horários e formas de pagamento. Em minutos seu link está pronto.' },
  { n: '04', title: 'Receba agendamentos', text: 'Divulgue sua página nas redes sociais. Os agendamentos chegam para você e para o profissional responsável.' },
];

const FAQ = [
  {
    q: 'O teste gratuito precisa de cartão de crédito?',
    a: 'Não. O teste de 3 meses é liberado automaticamente no primeiro cadastro do estabelecimento. Ao final, você escolhe se quer continuar: se não houver pagamento, o sistema concede mais 2 dias de tolerância antes de bloquear o acesso. Seus dados e o histórico de agendamentos nunca são apagados.',
  },
  {
    q: 'Posso testar o Premium e depois ficar no Essencial?',
    a: 'Pode. Durante o teste, os recursos do plano escolhido ficam liberados. A troca de plano pode ser feita a qualquer momento pelo painel, em Assinatura, e vale para as próximas cobranças.',
  },
  {
    q: 'Como funciona a cobrança?',
    a: 'A mensalidade é cobrada por fatura (Pix no Asaas). A confirmação do pagamento é feita pelo servidor, a partir do retorno seguro do provedor de pagamentos — nunca apenas pela tela do aplicativo.',
  },
  {
    q: 'Cada profissional tem o próprio acesso?',
    a: 'Sim. O proprietário cadastra o profissional e envia um convite por e-mail. Ele confirma o e-mail, define a própria senha e passa a usar o modo profissional, onde vê e edita apenas a própria agenda e dados.',
  },
  {
    q: 'Meus clientes precisam criar conta?',
    a: 'Não. O cliente pode agendar como visitante informando nome, data de nascimento e telefone/WhatsApp (ou e-mail com código de verificação). Ele recebe um link pessoal para confirmar, remarcar ou cancelar e pode recuperar o histórico pelo e-mail.',
  },
  {
    q: 'O sistema serve para salão de beleza e manicure, não só barbearia?',
    a: 'Sim. Serviços têm duração e preço livres, cada profissional pode ter os seus horários e serviços habilitados, e o visual acompanha as cores e o logotipo do seu estabelecimento.',
  },
];

export default async function LandingPage() {
  const plans = await loadPlans();
  const trialDays = Math.max(...plans.map((p) => p.trial_days), 0);
  const trialLabel = trialDays >= 90 ? '3 meses grátis' : trialDays >= 30 ? `${Math.round(trialDays / 30)} meses grátis` : `${trialDays} dias grátis`;

  return (
    <div className="min-h-screen bg-sand">
      {/* Aviso de demonstração quando o banco local não está acessível */}
      <header className="sticky top-0 z-40 border-b border-ink/6 bg-sand/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" aria-label="EstiloFlow — página inicial">
            <Brand />
          </Link>
          <nav className="hidden items-center gap-7 text-sm font-semibold text-ink/65 md:flex">
            <a href="#recursos" className="transition hover:text-ink">Recursos</a>
            <a href="#planos" className="transition hover:text-ink">Planos</a>
            <a href="#como-funciona" className="transition hover:text-ink">Como funciona</a>
            <a href="#duvidas" className="transition hover:text-ink">Dúvidas</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/meus-agendamentos" className="hidden text-sm font-semibold text-ink/65 transition hover:text-ink sm:inline-block">
              Meus agendamentos
            </Link>
            <Link href="/entrar" className="btn-ghost">Entrar</Link>
            <Link href="#planos" className="btn-primary btn-sm hidden sm:inline-flex">Começar grátis</Link>
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-32 right-[-10%] h-[460px] w-[460px] rounded-full bg-copper/15 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute top-40 left-[-12%] h-[380px] w-[380px] rounded-full bg-plum/10 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-6xl gap-14 px-5 pb-20 pt-14 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:pt-20">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-plum/15 bg-white/70 px-3.5 py-1.5 text-xs font-bold text-plum">
              <Gift size={14} aria-hidden="true" />
              {trialLabel} no primeiro cadastro · sem cartão
            </div>
            <h1 className="mt-6 font-display text-[42px] font-semibold leading-[1.06] tracking-tight text-ink sm:text-[56px]">
              Sua barbearia, salão ou estúdio de beleza com a <span className="relative whitespace-nowrap text-plum">agenda sempre cheia<svg className="absolute -bottom-2 left-0 h-2.5 w-full text-copper" viewBox="0 0 240 10" preserveAspectRatio="none" aria-hidden="true"><path d="M2 7c40-5 90-6 150-3 35 2 65 2 86-1" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" /></svg></span>.
            </h1>
            <p className="mt-7 max-w-xl text-[17px] leading-relaxed text-ink/65">
              O EstiloFlow reúne página pública com agendamento online, agenda sem conflitos, modo profissional, fila de espera,
              clube de assinaturas, estoque, financeiro e CRM. Tudo em um só lugar, com a sua marca — e sem instalar nada.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="#planos" className="btn-primary px-6 py-3.5 text-[15px]">
                Começar agora — {trialLabel}
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link href="#recursos" className="btn-secondary px-6 py-3.5 text-[15px]">
                Conhecer os recursos
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] font-medium text-ink/55">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck size={15} className="text-sage" aria-hidden="true" /> Dados isolados por estabelecimento</span>
              <span className="inline-flex items-center gap-1.5"><Smartphone size={15} className="text-sage" aria-hidden="true" /> Web + PWA</span>
              <span className="inline-flex items-center gap-1.5"><Instagram size={15} className="text-sage" aria-hidden="true" /> Link pronto para as redes</span>
            </div>
          </div>

          {/* Mockup ilustrativo do painel */}
          <div className="relative mx-auto w-full max-w-[480px]">
            <div className="absolute -left-5 top-16 hidden rounded-2xl border border-ink/8 bg-white px-4 py-3 shadow-lift sm:block" style={{ transform: 'rotate(-4deg)' }}>
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sage/15 text-sage"><Check size={16} aria-hidden="true" /></span>
                <div>
                  <p className="text-xs font-bold text-ink">Novo agendamento</p>
                  <p className="text-[11px] text-ink/50">Corte + barba · hoje, 15:30</p>
                </div>
              </div>
            </div>
            <div className="absolute -right-3 bottom-10 z-10 hidden rounded-2xl border border-ink/8 bg-plum px-4 py-3 text-white shadow-lift sm:block" style={{ transform: 'rotate(3deg)' }}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">Faturamento do mês</p>
              <p className="mt-0.5 font-display text-xl font-semibold">R$ 12.480</p>
              <p className="text-[11px] text-white/70">+18% em relação ao mês anterior</p>
            </div>
            <div className="card overflow-hidden rounded-[26px] p-0 shadow-lift" style={{ transform: 'rotate(1.2deg)' }}>
              <div className="brand-stripe h-1.5" />
              <div className="flex items-center justify-between border-b border-ink/6 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <BrandMark size={30} />
                  <div>
                    <p className="text-sm font-extrabold leading-tight">Studio Aurora</p>
                    <p className="text-[11px] text-ink/45">Painel · terça-feira, 22 de dezembro</p>
                  </div>
                </div>
                <span className="badge bg-sage/15 text-[#335647]">Ao vivo</span>
              </div>
              <div className="grid grid-cols-3 gap-3 px-5 pt-5">
                {[
                  { l: 'Hoje', v: '14', h: 'atendimentos' },
                  { l: 'Confirmados', v: '9', h: 'de 14' },
                  { l: 'Ticket médio', v: 'R$ 68', h: 'no mês' },
                ].map((s) => (
                  <div key={s.l} className="rounded-xl bg-mist px-3 py-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-ink/40">{s.l}</p>
                    <p className="mt-1 font-display text-xl font-semibold text-ink">{s.v}</p>
                    <p className="text-[10px] text-ink/45">{s.h}</p>
                  </div>
                ))}
              </div>
              <div className="space-y-2.5 px-5 pb-5 pt-4">
                {[
                  { t: '09:00', n: 'Mariana Alves', s: 'Corte + escova', p: 'Rafa', c: 'bg-plum', v: 'R$ 90' },
                  { t: '10:30', n: 'Pedro Santos', s: 'Corte masculino', p: 'Rafa', c: 'bg-copper', v: 'R$ 50' },
                  { t: '11:00', n: 'Juliana Costa', s: 'Design de unhas', p: 'Bia', c: 'bg-sage', v: 'R$ 65' },
                  { t: '13:30', n: 'Lucas Ferreira', s: 'Barba completa', p: 'Rafa', c: 'bg-gold', v: 'Clube' },
                ].map((a) => (
                  <div key={a.t} className="flex items-center gap-3 rounded-xl border border-ink/6 bg-white px-3 py-2.5">
                    <span className="w-10 shrink-0 text-xs font-extrabold tabular-nums text-ink/70">{a.t}</span>
                    <span className={`h-8 w-1 shrink-0 rounded-full ${a.c}`} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-bold text-ink">{a.n}</p>
                      <p className="truncate text-[11px] text-ink/50">{a.s} · {a.p}</p>
                    </div>
                    <span className="shrink-0 text-xs font-bold text-ink/65">{a.v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAIXA DE VALOR */}
      <section className="border-y border-ink/6 bg-white/60">
        <div className="mx-auto grid max-w-6xl gap-6 px-5 py-8 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Scissors, title: 'Feito para beleza', text: 'Barbearias, salões, manicures, estúdios e espaços de estética.' },
            { icon: Clock, title: 'Agenda sem conflito', text: 'Regras validadas no servidor e no banco, mesmo com acessos simultâneos.' },
            { icon: ShieldCheck, title: 'Cada loja no seu espaço', text: 'Isolamento por estabelecimento com RLS no PostgreSQL.' },
            { icon: Store, title: 'Sua marca, suas cores', text: 'Painel e página pública personalizados com as cores do seu negócio.' },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-plum/8 text-plum">
                <item.icon size={19} aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-ink">{item.title}</p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-ink/55">{item.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* RECURSOS */}
      <section id="recursos" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <div className="max-w-2xl">
          <div className="eyebrow">Tudo o que o seu negócio precisa</div>
          <h2 className="mt-3 font-display text-4xl font-semibold leading-tight tracking-tight text-ink sm:text-[42px]">
            Do primeiro horário à fidelização do cliente
          </h2>
          <p className="mt-4 text-[16px] leading-relaxed text-ink/60">
            Comece pelo Essencial para digitalizar a agenda e receber clientes online. Quando quiser controlar o dinheiro, o
            estoque e a retenção, o Premium entra em ação sem migração e sem dor de cabeça.
          </p>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <article key={f.title} className="card group p-6 transition duration-200 hover:-translate-y-0.5 hover:shadow-lift">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-plum/8 text-plum transition group-hover:bg-plum group-hover:text-white">
                <f.icon size={20} aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-[15px] font-extrabold text-ink">{f.title}</h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-ink/60">{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* COMO FUNCIONA */}
      <section id="como-funciona" className="bg-ink py-20 text-sand">
        <div className="mx-auto max-w-6xl px-5">
          <div className="max-w-2xl">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-copper">Do cadastro ao primeiro cliente</div>
            <h2 className="mt-3 font-display text-4xl font-semibold leading-tight tracking-tight sm:text-[42px]">
              Quatro passos. Uma tarde de configuração.
            </h2>
          </div>
          <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s) => (
              <div key={s.n} className="relative border-t border-sand/15 pt-5">
                <span className="absolute -top-4 left-0 bg-ink pr-3 font-display text-2xl font-semibold text-copper">{s.n}</span>
                <h3 className="mt-2 text-lg font-bold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-sand/65">{s.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-14 flex flex-col items-start gap-4 rounded-3xl bg-white/5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div className="flex items-center gap-4">
              <div className="hidden h-12 w-12 items-center justify-center rounded-full bg-copper/20 text-copper sm:flex">
                <Star size={22} aria-hidden="true" />
              </div>
              <div>
                <p className="font-display text-xl font-semibold">Pronto para ver o EstiloFlow com as cores do seu negócio?</p>
                <p className="mt-1 text-sm text-sand/60">Crie sua conta em poucos minutos. Sem cartão de crédito durante o teste.</p>
              </div>
            </div>
            <Link href="#planos" className="btn bg-copper px-6 py-3 text-ink hover:bg-copper/90">
              Escolher meu plano
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* PLANOS */}
      <section id="planos" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <div className="mx-auto max-w-2xl text-center">
          <div className="eyebrow">Planos simples e transparentes</div>
          <h2 className="mt-3 font-display text-4xl font-semibold leading-tight tracking-tight text-ink sm:text-[42px]">
            Escolha como quer começar
          </h2>
          <p className="mt-4 text-[16px] leading-relaxed text-ink/60">
            {trialLabel} para testar tudo no primeiro cadastro do estabelecimento. Depois, você decide continuar pelo plano que
            faz sentido para o seu momento.
          </p>
        </div>
        <div className="mx-auto mt-12 grid max-w-4xl gap-6 lg:grid-cols-2">
          {plans.map((plan, idx) => {
            const isPremium = Boolean(plan.features?.finance || plan.features?.club || plan.features?.inventory || plan.features?.crm);
            const highlight = isPremium || (plans.length === 1 && idx === 0);
            return (
              <article
                key={plan.id}
                className={
                  highlight
                    ? 'relative flex flex-col rounded-3xl bg-ink p-8 text-sand shadow-lift'
                    : 'relative flex flex-col rounded-3xl border border-ink/10 bg-white p-8 shadow-soft'
                }
              >
                {highlight && (
                  <span className="absolute -top-3 right-7 rounded-full bg-copper px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-ink">
                    Mais completo
                  </span>
                )}
                <div className="flex items-center justify-between">
                  <h3 className={`font-display text-2xl font-semibold ${highlight ? 'text-white' : 'text-ink'}`}>{plan.name}</h3>
                  <span className={`badge ${highlight ? 'bg-white/10 text-sand' : 'bg-plum/8 text-plum'}`}>
                    <Gift size={12} aria-hidden="true" />
                    {plan.trial_days >= 90 ? '3 meses grátis' : `${plan.trial_days} dias grátis`}
                  </span>
                </div>
                <p className={`mt-2.5 text-sm leading-relaxed ${highlight ? 'text-sand/65' : 'text-ink/55'}`}>{plan.description}</p>
                <div className="mt-6 flex items-end gap-1.5">
                  <span className={`font-display text-[44px] font-semibold leading-none tracking-tight ${highlight ? 'text-white' : 'text-ink'}`}>
                    {formatBRL(plan.price_cents)}
                  </span>
                  <span className={`pb-1 text-sm ${highlight ? 'text-sand/55' : 'text-ink/45'}`}>/mês</span>
                </div>
                <p className={`mt-2 text-xs ${highlight ? 'text-sand/50' : 'text-ink/45'}`}>
                  Após o teste, cobrança mensal. Cancelamento simples e dados sempre preservados.
                </p>
                <ul className="mt-7 flex-1 space-y-3">
                  {planFeatureList(plan).map((f, i) => {
                    const muted = f.startsWith('Premium:');
                    return (
                      <li key={i} className="flex items-start gap-2.5 text-sm leading-snug">
                        {muted ? (
                          <Crown size={16} className={highlight ? 'mt-0.5 shrink-0 text-sand/35' : 'mt-0.5 shrink-0 text-ink/25'} aria-hidden="true" />
                        ) : (
                          <Check size={16} className={`mt-0.5 shrink-0 ${highlight ? 'text-copper' : 'text-sage'}`} aria-hidden="true" />
                        )}
                        <span className={muted ? (highlight ? 'text-sand/45' : 'text-ink/40') : highlight ? 'text-sand/90' : 'text-ink/80'}>{f}</span>
                      </li>
                    );
                  })}
                </ul>
                <Link
                  href={`/cadastro?plano=${encodeURIComponent(plan.slug)}`}
                  className={`mt-8 inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-bold transition ${
                    highlight ? 'bg-copper text-ink hover:bg-copper/90' : 'bg-plum text-white hover:bg-plum/90'
                  }`}
                >
                  Começar com {plan.name}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <p className={`mt-3 text-center text-[11px] ${highlight ? 'text-sand/45' : 'text-ink/40'}`}>
                  Teste liberado no primeiro cadastro · tolerância de {plan.grace_days} dias após o vencimento
                </p>
              </article>
            );
          })}
        </div>
        <p className="mx-auto mt-8 max-w-2xl text-center text-xs leading-relaxed text-ink/45">
          Os valores e recursos de cada plano são definidos pela administração da plataforma e ficam sempre atualizados nesta
          página. O valor cobrado é o do plano escolhido no momento da contratação.
        </p>
      </section>

      {/* DÚVIDAS */}
      <section id="duvidas" className="border-t border-ink/6 bg-white/50">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <div className="eyebrow">Perguntas frequentes</div>
            <h2 className="mt-3 font-display text-4xl font-semibold leading-tight tracking-tight text-ink">Ainda com dúvidas?</h2>
            <p className="mt-4 text-sm leading-relaxed text-ink/55">
              Reunimos as perguntas que mais recebemos de donos de barbearias, salões e estúdios de beleza. Se precisar de
              ajuda para escolher, comece pelo teste gratuito: você pode trocar de plano depois.
            </p>
            <Link href="/cadastro?plano=essencial" className="btn-secondary mt-6">
              Criar minha conta
            </Link>
          </div>
          <div className="divide-y divide-ink/8">
            {FAQ.map((item) => (
              <details key={item.q} className="group py-5">
                <summary className="flex list-none items-center justify-between gap-4 text-left text-[15px] font-bold text-ink marker:content-none">
                  {item.q}
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-plum/8 text-plum transition group-open:rotate-45">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M12 5v14M5 12h14" strokeLinecap="round" /></svg>
                  </span>
                </summary>
                <p className="mt-3 max-w-2xl pr-8 text-sm leading-relaxed text-ink/60">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CTA FINAL */}
      <section className="mx-auto max-w-6xl px-5 py-20">
        <div className="relative overflow-hidden rounded-[32px] bg-plum px-7 py-12 text-white sm:px-12 sm:py-16">
          <div className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-copper/25 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 h-72 w-72 rounded-full bg-gold/15 blur-3xl" aria-hidden="true" />
          <div className="relative max-w-2xl">
            <Badge tone="gold" className="bg-white/15 text-gold">Teste grátis de {trialLabel.replace(' grátis', '')}</Badge>
            <h2 className="mt-4 font-display text-4xl font-semibold leading-[1.1] tracking-tight sm:text-[44px]">
              Seu salão organizado hoje, com a agenda aberta amanhã.
            </h2>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-white/70">
              Crie sua página, cadastre seus serviços e equipe, e compartilhe seu link. O primeiro agendamento online pode
              acontecer hoje mesmo.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="#planos" className="btn bg-white px-6 py-3.5 text-plum hover:bg-sand">
                Quero começar grátis
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link href="/entrar" className="btn border border-white/25 px-6 py-3.5 text-white hover:bg-white/10">
                Já tenho conta
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-ink/6 bg-white/50">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Brand />
            <p className="mt-2 max-w-sm text-xs leading-relaxed text-ink/50">
              Gestão para barbearias, salões e manicures. Agenda online, clube de assinaturas, estoque, financeiro e CRM em
              uma plataforma feita para o seu negócio.
            </p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-[13px] font-semibold text-ink/55">
            <a href="#recursos" className="hover:text-ink">Recursos</a>
            <a href="#planos" className="hover:text-ink">Planos</a>
            <Link href="/meus-agendamentos" className="hover:text-ink">Meus agendamentos</Link>
            <Link href="/entrar" className="hover:text-ink">Entrar</Link>
          </div>
        </div>
        <div className="mx-auto max-w-6xl px-5 pb-8 text-[11px] text-ink/40">
          © {new Date().getFullYear()} EstiloFlow. Nome provisório do produto. Pagamentos processados via Asaas.
        </div>
      </footer>
    </div>
  );
}
