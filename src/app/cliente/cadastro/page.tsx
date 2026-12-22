import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { Brand, BrandMark } from '@/components/ui';
import { getMyContext, homePathForContext } from '@/lib/auth';
import { ClientSignupForm } from './signup-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Criar conta de cliente' };

export default async function ClientSignupPage() {
  const ctx = await getMyContext();
  if (ctx) redirect(homePathForContext(ctx));

  return (
    <div className="flex min-h-screen flex-col bg-sand">
      <header className="border-b border-ink/6 bg-sand/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" aria-label="EstiloFlow — página inicial"><Brand /></Link>
          <Link href="/entrar" className="btn-ghost text-xs">Sou estabelecimento</Link>
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-10 px-5 py-12 lg:grid-cols-2">
        <div className="hidden lg:block">
          <div className="eyebrow">Área do cliente</div>
          <h1 className="mt-3 font-display text-4xl font-semibold leading-[1.1] tracking-tight text-ink">
            Seus horários em um só lugar.
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink/60">
            Crie sua conta gratuita para confirmar presença, remarcar ou cancelar seus agendamentos em qualquer barbearia,
            salão ou manicure que use o EstiloFlow. Se você já agendou sem conta, tudo aparece automaticamente aqui.
          </p>
          <div className="mt-10 flex items-center gap-3 rounded-2xl border border-ink/8 bg-white/70 p-4 text-xs leading-relaxed text-ink/55">
            <BrandMark size={34} />
            <p>Um único login para todos os estabelecimentos. Sem spam, sem complicação.</p>
          </div>
        </div>
        <div className="card w-full p-6 sm:p-8">
          <div className="mb-6">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Criar conta</h2>
            <p className="mt-1 text-sm text-ink/55">Leva menos de um minuto. Confirmamos seu e-mail com um código.</p>
          </div>
          <ClientSignupForm />
        </div>
      </main>
    </div>
  );
}
