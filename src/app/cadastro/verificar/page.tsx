import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { Brand, BrandMark } from '@/components/ui';
import { isEmailDevMode } from '@/lib/email';
import { getPendingSignup } from '../actions';
import { VerifyForm } from './verify-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Confirme seu e-mail' };

export default async function VerifySignupPage({ searchParams }: { searchParams: Promise<{ dev?: string }> }) {
  const sp = await searchParams;
  const pending = await getPendingSignup();
  if (!pending) redirect('/cadastro');
  const devCode = isEmailDevMode() && sp.dev && /^\d{6}$/.test(sp.dev) ? sp.dev : null;

  return (
    <div className="flex min-h-screen flex-col bg-sand">
      <header className="border-b border-ink/6 bg-sand/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" aria-label="EstiloFlow — página inicial">
            <Brand />
          </Link>
          <Link href="/entrar" className="btn-ghost">Já tenho conta</Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-5 py-10 sm:py-14">
        <div className="card p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-plum text-sm font-extrabold text-white">2</span>
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">Confirme seu e-mail</h1>
              <p className="text-[13px] text-ink/50">Etapa 2 de 2 — falta pouco para sua página existir.</p>
            </div>
          </div>

          {devCode && (
            <div className="mb-5 rounded-xl border border-copper/30 bg-copper/10 px-4 py-3 text-sm text-[#7a4a2e]">
              <strong>Modo desenvolvimento:</strong> seu código é{' '}
              <span className="font-mono text-base font-bold tracking-widest">{devCode}</span>
            </div>
          )}

          <div className="mb-6 rounded-2xl bg-mist p-4 text-sm">
            <p className="text-[12px] font-bold uppercase tracking-wider text-ink/40">Estabelecimento</p>
            <p className="mt-1 text-[15px] font-extrabold text-ink">{pending.payload.name}</p>
            <p className="mt-1.5 text-xs text-ink/55">
              Plano <strong>{pending.payload.plan_slug === 'premium' ? 'Premium' : 'Essencial'}</strong> · teste grátis de 3
              meses liberado na criação da conta · e-mail {pending.email}
            </p>
          </div>

          <VerifyForm email={pending.email} devCode={devCode} />
        </div>
        <div className="mt-6 flex items-center gap-3 px-2 text-xs leading-relaxed text-ink/45">
          <BrandMark size={28} />
          <p>
            Não recebeu o e-mail? Confira a caixa de spam ou reenvie o código. O código expira em 15 minutos e pode ser usado
            até 5 vezes.
          </p>
        </div>
      </main>
    </div>
  );
}
