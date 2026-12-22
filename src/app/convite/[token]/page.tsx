import Link from 'next/link';
import type { Metadata } from 'next';
import { Brand, BrandMark, Notice } from '@/components/ui';
import { findInviteByToken, inviteProfessionalName, inviteState } from '@/lib/invites';
import { findAuthUserByEmail } from '@/lib/users';
import { createAdminClient } from '@/lib/supabase/admin';
import { InviteForm } from './invite-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Convite da equipe' };

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-sand">
      <header className="border-b border-ink/6 bg-sand/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" aria-label="EstiloFlow — página inicial"><Brand /></Link>
          <Link href="/entrar" className="btn-ghost">Já tenho conta</Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-lg flex-1 px-5 py-10 sm:py-14">{children}</main>
    </div>
  );
}

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await findInviteByToken(token);

  if (!invite) {
    return (
      <Shell>
        <div className="card p-8 text-center">
          <BrandMark size={44} className="mx-auto" />
          <h1 className="mt-4 font-display text-2xl font-semibold">Convite inválido</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink/55">
            Este link não existe ou já foi substituído. Peça ao estabelecimento que envie um novo convite para o seu e-mail.
          </p>
          <Link href="/entrar" className="btn-secondary mt-6">Ir para o login</Link>
        </div>
      </Shell>
    );
  }

  const state = inviteState(invite);
  const est = invite.establishments as unknown as { name: string; primary_color: string; logo_url: string | null } | null;
  const email = String(invite.email);

  if (state === 'used') {
    return (
      <Shell>
        <div className="card p-8 text-center">
          <BrandMark size={44} className="mx-auto" />
          <h1 className="mt-4 font-display text-2xl font-semibold">Convite já utilizado</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink/55">
            O acesso de <strong>{inviteProfessionalName(invite)}</strong> já foi ativado. Entre com seu e-mail e senha para abrir
            o modo profissional.
          </p>
          <Link href="/entrar?next=%2Fprofissional" className="btn-primary mt-6">Entrar</Link>
        </div>
      </Shell>
    );
  }

  if (state === 'expired') {
    return (
      <Shell>
        <div className="card p-8 text-center">
          <BrandMark size={44} className="mx-auto" />
          <h1 className="mt-4 font-display text-2xl font-semibold">Convite expirado</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink/55">
            Este convite perdeu a validade. Peça a <strong>{est?.name ?? 'seu estabelecimento'}</strong> para reenviar o convite
            e tente novamente.
          </p>
          <Link href="/" className="btn-secondary mt-6">Voltar ao início</Link>
        </div>
      </Shell>
    );
  }

  const admin = createAdminClient();
  const hasAccount = Boolean(await findAuthUserByEmail(admin, email));

  return (
    <Shell>
      <div className="card p-6 sm:p-8">
        <div className="flex items-center gap-3">
          {est?.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={est.logo_url} alt="" className="h-12 w-12 rounded-2xl object-cover" />
          ) : (
            <BrandMark size={48} />
          )}
          <div>
            <p className="eyebrow">Convite para a equipe</p>
            <h1 className="font-display text-2xl font-semibold leading-tight tracking-tight text-ink">{est?.name ?? 'Estabelecimento'}</h1>
          </div>
        </div>
        <p className="mt-5 text-sm leading-relaxed text-ink/65">
          Olá, <strong>{inviteProfessionalName(invite)}</strong>! Você foi convidado para fazer parte da equipe. Confirme o e-mail
          e defina sua senha para acessar o <strong>modo profissional</strong>: sua agenda, a fila de espera, seus dados e novos
          agendamentos.
        </p>
        <ul className="mt-4 space-y-2 rounded-2xl bg-mist p-4 text-[13px] text-ink/65">
          <li>• Veja e edite somente a sua própria agenda.</li>
          <li>• Edite seu nome, foto, WhatsApp e biografia.</li>
          <li>• Crie marcações para clientes que chegarem sem hora marcada.</li>
        </ul>
        <div className="mt-6">
          <InviteForm token={token} email={email} hasAccount={hasAccount} />
        </div>
        {hasAccount && (
          <Notice
            className="mt-4"
            error={undefined}
          />
        )}
      </div>
    </Shell>
  );
}
