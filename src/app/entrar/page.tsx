import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { Brand, BrandMark, Notice } from '@/components/ui';
import { getMyContext, homePathForContext, safeNextPath } from '@/lib/auth';
import { LoginForm } from './login-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Entrar' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; ok?: string }> }) {
  const sp = await searchParams;
  const ctx = await getMyContext();
  if (ctx) {
    const fallback = homePathForContext(ctx);
    redirect(sp.next ? safeNextPath(sp.next, fallback) : fallback);
  }
  const okCode = sp.ok === 'conta-criada' ? 'conta-criada' : null;

  return (
    <div className="flex min-h-screen flex-col bg-sand">
      <header className="border-b border-ink/6 bg-sand/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" aria-label="EstiloFlow — página inicial"><Brand /></Link>
          <Link href="/cadastro" className="btn-ghost">Criar conta</Link>
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-10 px-5 py-12 lg:grid-cols-2">
        <div className="hidden lg:block">
          <div className="eyebrow">Bem-vindo de volta</div>
          <h1 className="mt-3 font-display text-4xl font-semibold leading-[1.1] tracking-tight text-ink">
            Sua agenda está esperando por você.
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink/60">
            Entre para ver os agendamentos do dia, confirmar presenças, organizar a fila e acompanhar a sua assinatura.
            Profissionais de equipe também entram por aqui, com o e-mail convidado.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-ink/65">
            {['Proprietário do estabelecimento → painel completo', 'Profissional convidado → modo profissional', 'Cliente com conta → seus agendamentos'].map((t) => (
              <li key={t} className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-copper" />
                {t}
              </li>
            ))}
          </ul>
          <div className="mt-10 flex items-center gap-3 rounded-2xl border border-ink/8 bg-white/70 p-4 text-xs leading-relaxed text-ink/55">
            <BrandMark size={34} />
            <p>O sistema leva você automaticamente para a área certa depois do login.</p>
          </div>
        </div>
        <div className="card w-full p-6 sm:p-8">
          <div className="mb-6">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Entrar</h2>
            <p className="mt-1 text-sm text-ink/55">Use o e-mail e a senha da sua conta.</p>
          </div>
          {okCode && <Notice ok={okCode} className="mb-4" />}
          <LoginForm next={sp.next ? safeNextPath(sp.next, '') : undefined} />
          <div className="mt-6 border-t border-ink/8 pt-4 text-center text-xs leading-relaxed text-ink/50">
            É cliente? <Link href="/cliente/entrar" className="link">Entrar na área do cliente</Link>
            <br />
            Quer ver seus horários sem senha? <Link href="/meus-agendamentos" className="link">Meus agendamentos</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
