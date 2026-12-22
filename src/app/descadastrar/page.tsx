import Link from 'next/link';
import type { Metadata } from 'next';
import { MailX, ShieldCheck } from 'lucide-react';
import { Brand, Notice } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { parseUnsubscribeToken } from '@/lib/campaigns';
import { noticeParams } from '@/lib/errors';
import { createAdminClient } from '@/lib/supabase/admin';
import { confirmUnsubscribeAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Deixar de receber promoções' };

function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  if (!domain) return '***';
  const visible = user.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(2, user.length - 2))}@${domain}`;
}

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const { error, ok } = noticeParams(sp);
  const token = typeof sp.t === 'string' ? sp.t : '';
  const clientId = parseUnsubscribeToken(token);

  let info: { name: string; email: string; accepts_marketing: boolean } | null = null;
  if (clientId) {
    const admin = createAdminClient();
    const { data } = await admin.from('clients').select('name,email,accepts_marketing').eq('id', clientId).maybeSingle();
    if (data?.email) info = data as { name: string; email: string; accepts_marketing: boolean };
  }

  return (
    <div className="flex min-h-screen flex-col bg-sand">
      <header className="border-b border-ink/6">
        <div className="mx-auto flex h-16 max-w-3xl items-center px-5">
          <Link href="/" aria-label="EstiloFlow — página inicial"><Brand /></Link>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 py-12">
        <div className="card p-6 sm:p-8" data-testid="unsubscribe-card">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-plum/8 text-plum">
            <MailX size={22} aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight text-ink">Deixar de receber promoções</h1>
          <Notice error={error} ok={ok} className="mt-4" />

          {ok === 'descadastrado' || (info && !info.accepts_marketing && !error) ? (
            <div className="mt-4 space-y-4">
              <div className="flex items-start gap-2.5 rounded-xl bg-sage/10 px-4 py-3 text-sm text-ink/70">
                <ShieldCheck size={18} className="mt-0.5 shrink-0 text-sage" aria-hidden="true" />
                <p>
                  Pronto! {info ? <>O e-mail <strong>{maskEmail(info.email)}</strong></> : 'Este e-mail'} não receberá mais campanhas
                  e promoções dos estabelecimentos que usam o EstiloFlow.
                </p>
              </div>
              <p className="text-xs leading-relaxed text-ink/50">
                Você continuará recebendo apenas os e-mails essenciais dos seus agendamentos, como confirmações, lembretes e
                cancelamentos.
              </p>
            </div>
          ) : info ? (
            <>
              <p className="mt-3 text-sm leading-relaxed text-ink/60">
                Confirmamos que <strong className="text-ink">{info.name}</strong> (<strong className="text-ink">{maskEmail(info.email)}</strong>)
                deixará de receber campanhas, novidades e promoções por e-mail. Você continuará recebendo apenas comunicações
                essenciais sobre agendamentos.
              </p>
              <form action={confirmUnsubscribeAction} className="mt-6" data-testid="unsubscribe-form">
                <input type="hidden" name="t" value={token} />
                <SubmitButton pendingLabel="Processando…" data-testid="unsubscribe-confirm">
                  Confirmar descadastro
                </SubmitButton>
              </form>
            </>
          ) : (
            <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              Este link de descadastro é inválido ou expirou. Se você ainda receber promoções, responda ao e-mail pedindo para
              ser removido.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
