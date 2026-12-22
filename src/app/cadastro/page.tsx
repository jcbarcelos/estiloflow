import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { Brand, BrandMark } from '@/components/ui';
import { SignupForm } from './signup-form';
import { createAnonClient } from '@/lib/supabase/server';
import { getMyContext, homePathForContext } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Criar conta' };

const FALLBACK_PLANS = [
  { slug: 'essencial', name: 'Essencial', description: 'Tudo para digitalizar a agenda e receber clientes online.', price_cents: 4990, trial_days: 90 },
  { slug: 'premium', name: 'Premium', description: 'Gestão completa: financeiro, estoque, clube de assinaturas e CRM.', price_cents: 8990, trial_days: 90 },
];

async function loadPlans() {
  try {
    const supabase = createAnonClient();
    const { data } = await supabase
      .from('plans')
      .select('slug,name,description,price_cents,trial_days')
      .eq('is_active', true)
      .order('sort_order');
    if (data && data.length > 0) return data;
  } catch {
    /* usa fallback */
  }
  return FALLBACK_PLANS;
}

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ plano?: string }> }) {
  const ctx = await getMyContext();
  if (ctx) redirect(homePathForContext(ctx));
  const sp = await searchParams;
  const plans = await loadPlans();
  const defaultPlan = plans.some((p) => p.slug === sp.plano) ? (sp.plano as string) : plans[0].slug;

  return (
    <div className="min-h-screen bg-sand">
      <header className="border-b border-ink/6 bg-sand/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" aria-label="EstiloFlow — página inicial"><Brand /></Link>
          <Link href="/entrar" className="btn-ghost">Já tenho conta</Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-10 px-5 py-10 lg:grid-cols-[0.85fr_1.15fr] lg:py-14">
        <aside className="order-2 lg:order-1">
          <div className="lg:sticky lg:top-24">
            <div className="eyebrow">Comece agora</div>
            <h1 className="mt-3 font-display text-4xl font-semibold leading-[1.1] tracking-tight text-ink">
              Crie sua conta e deixe sua agenda pronta para receber clientes.
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-ink/60">
              Preencha os dados do estabelecimento, confirme o e-mail com o código que vamos enviar e pronto: você já entra
              logado para montar sua página.
            </p>
            <ul className="mt-8 space-y-4">
              {[
                { t: 'Teste grátis por 3 meses', d: 'No primeiro cadastro do estabelecimento, sem cartão de crédito.' },
                { t: 'Confirmação por código no e-mail', d: 'Protege sua conta e garante que o link da sua página é seu.' },
                { t: 'Configuração guiada', d: 'Logo, capa, cores, serviços, equipe e horários em um único fluxo.' },
                { t: 'Dados sempre seus', d: 'Se não continuar, o acesso é bloqueado após a tolerância, mas o histórico é preservado.' },
              ].map((item) => (
                <li key={item.t} className="flex gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sage/15 text-[#335647]">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true"><path d="m5 12 5 5 9-10" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </span>
                  <div>
                    <p className="text-sm font-bold text-ink">{item.t}</p>
                    <p className="text-[13px] leading-relaxed text-ink/55">{item.d}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-8 hidden items-center gap-3 rounded-2xl border border-ink/8 bg-white p-4 lg:flex">
              <BrandMark size={40} />
              <p className="text-xs leading-relaxed text-ink/55">
                Seus dados ficam isolados dos demais estabelecimentos e protegidos por políticas de acesso no banco de dados.
              </p>
            </div>
          </div>
        </aside>

        <section className="order-1 lg:order-2">
          <div className="card p-6 sm:p-8">
            <div className="mb-6 flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-plum text-sm font-extrabold text-white">1</span>
              <div>
                <h2 className="text-lg font-extrabold text-ink">Dados do estabelecimento</h2>
                <p className="text-[13px] text-ink/50">Etapa 1 de 2 — depois você confirma o código enviado por e-mail.</p>
              </div>
            </div>
            <SignupForm plans={plans} defaultPlan={defaultPlan} />
          </div>
        </section>
      </main>
    </div>
  );
}
