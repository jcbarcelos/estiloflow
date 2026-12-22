import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { Brand, BrandMark, Notice } from '@/components/ui';
import { getMyContext, homePathForContext, safeNextPath } from '@/lib/auth';
import { LoginForm } from '@/app/entrar/login-form';
import { okMessage } from '@/lib/errors';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Entrar — Área do cliente' };

export default async function ClientLoginPage({ searchParams }: { searchParams: Promise<{ next?: string; ok?: string }> }) {
  const sp = await searchParams;
  const ctx = await getMyContext();
  if (ctx) {
    const fallback = '/cliente';
    const target = sp.next ? safeNextPath(sp.next, fallback) : fallback;
    redirect(target);
  }
  const okCode = sp.ok === 'cliente-cadastrado' ? 'cliente-cadastrado' : null;

  return (
    <div className="flex min-h-screen flex-col bg-sand">
      <header className="border-b border-ink/6 bg-sand/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" aria-label="EstiloFlow — página inicial"><Brand /></Link>
          <Link href="/" className="btn-ghost text-xs">Voltar ao início</Link>
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-10 px-5 py-12 lg:grid-cols-2">
        <div className="hidden lg:block">
          <div className="eyebrow">Área do cliente</div>
          <h1 className="mt-3 font-display text-4xl font-semibold leading-[1.1] tracking-tight text-ink">
            Entre para ver seus horários.
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink/60">
            Acompanhe seus próximos agendamentos em todos os estabelecimentos, confirme presença e remarque quando precisar.
            Se você agendou sem conta, também pode recuperar tudo pelo e-mail em “Meus agendamentos”.
          </p>
          <div className="mt-10 flex items-center gap-3 rounded-2xl border border-ink/8 bg-white/70 p-4 text-xs leading-relaxed text-ink/55">
            <BrandMark size={34} />
            <p>É dono ou profissional de um estabelecimento? Entre pelo <Link href="/entrar" className="link">acesso do estabelecimento</Link>.</p>
          </div>
        </div>
        <div className="card w-full p-6 sm:p-8">
          <div className="mb-6">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Entrar</h2>
            <p className="mt-1 text-sm text-ink/55">Use o e-mail e a senha da sua conta de cliente.</p>
          </div>
          {okCode && <Notice ok={okCode} className="mb-4" />}
          {sp.ok === 'saiu' && <Notice ok="saiu" className="mb-4" />}
          <LoginForm next={sp.next ? safeNextPath(sp.next, '/cliente') : '/cliente'} />
          <div className="mt-6 border-t border-ink/8 pt-4 text-center text-xs leading-relaxed text-ink/50">
            Ainda não tem conta? <Link href="/cliente/cadastro" className="link">Criar conta de cliente</Link>
            <br />
            Agendou sem conta? <Link href="/meus-agendamentos" className="link">Consultar por e-mail</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
