import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AtSign, Inbox, Mail, MailWarning, RefreshCw, Terminal } from 'lucide-react';
import { Badge, cn } from '@/components/ui';
import { formatDateTime } from '@/lib/datetime';
import { isEmailDevMode } from '@/lib/email';
import { createAdminClient } from '@/lib/supabase/admin';
import { isUuid } from '@/lib/validation';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'E-mails (desenvolvimento)' };

interface OutboxRow {
  id: string;
  to_email: string;
  subject: string;
  html: string;
  text_content: string;
  template: string;
  status: 'sent' | 'failed' | 'dev';
  provider: string;
  error: string | null;
  created_at: string;
}

const STATUS_META: Record<string, { label: string; tone: 'sage' | 'amber' | 'red' }> = {
  sent: { label: 'Enviado', tone: 'sage' },
  dev: { label: 'Dev (console)', tone: 'amber' },
  failed: { label: 'Falhou', tone: 'red' },
};

export default async function DevEmailsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Nunca expor a caixa de e-mails de desenvolvimento em produção.
  if (process.env.NODE_ENV === 'production') notFound();

  const sp = await searchParams;
  const admin = createAdminClient();
  const { data } = await admin
    .from('email_outbox')
    .select('id,to_email,subject,html,text_content,template,status,provider,error,created_at')
    .order('created_at', { ascending: false })
    .limit(60);

  const emails = (data ?? []) as OutboxRow[];
  const requestedId = typeof sp.id === 'string' && isUuid(sp.id) ? sp.id : null;
  const selected = emails.find((e) => e.id === requestedId) ?? emails[0] ?? null;
  const counts = emails.reduce(
    (acc, e) => {
      acc[e.status] = (acc[e.status] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  return (
    <div className="min-h-screen bg-mist" data-testid="dev-emails-page">
      <header className="border-b border-ink/8 bg-ink text-sand">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-copper">
              <Terminal size={19} aria-hidden="true" />
            </span>
            <div>
              <p className="flex items-center gap-2 text-sm font-extrabold">
                Caixa de e-mails de desenvolvimento
                <span className="rounded-full bg-copper/25 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-widest text-copper">
                  Apenas dev
                </span>
              </p>
              <p className="text-xs text-sand/55">
                Tudo o que o app envia fica registrado em <code className="text-sand/75">email_outbox</code> — códigos OTP, convites,
                confirmações, campanhas e cobranças.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <Link href="/" className="rounded-lg px-3 py-1.5 font-bold text-sand/70 hover:bg-white/10 hover:text-white">Início</Link>
            <Link href="/dev/emails" className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 font-bold text-white hover:bg-white/15">
              <RefreshCw size={13} aria-hidden="true" /> Atualizar
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 font-semibold text-ink/60 shadow-soft">
            <Inbox size={13} className="text-plum" aria-hidden="true" /> {emails.length} e-mail(s) recentes
          </span>
          {Object.entries(STATUS_META).map(([key, meta]) => (
            <Badge key={key} tone={meta.tone}>
              {meta.label}: {counts[key] ?? 0}
            </Badge>
          ))}
          <span className="text-ink/45">
            Modo de e-mail: <strong className="text-ink/65">{isEmailDevMode() ? 'desenvolvimento (sem envio real)' : 'provedor configurado'}</strong>
          </span>
        </div>

        {emails.length === 0 ? (
          <div className="card flex flex-col items-center px-6 py-14 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-plum/8 text-plum">
              <Mail size={26} aria-hidden="true" />
            </span>
            <h1 className="mt-3 text-lg font-extrabold text-ink">Nenhum e-mail registrado ainda</h1>
            <p className="mt-1 max-w-md text-sm leading-relaxed text-ink/55">
              Faça um cadastro, peça um código de confirmação ou crie um convite de profissional. O e-mail gerado aparecerá aqui
              com o HTML completo e o código de verificação.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[370px_1fr]">
            <ul className="max-h-[calc(100vh-190px)] space-y-2 overflow-y-auto pr-1" data-testid="dev-email-list">
              {emails.map((e) => {
                const meta = STATUS_META[e.status] ?? STATUS_META.dev;
                const active = selected?.id === e.id;
                return (
                  <li key={e.id}>
                    <Link
                      href={`/dev/emails?id=${e.id}`}
                      className={cn(
                        'block rounded-2xl border bg-white px-4 py-3 transition',
                        active ? 'border-plum/45 bg-plum/[0.03] shadow-soft' : 'border-ink/8 hover:border-plum/25',
                      )}
                      data-testid={`dev-email-item-${e.id}`}
                      aria-current={active ? 'true' : undefined}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-bold text-ink/70">
                          <AtSign size={12} className="shrink-0 text-plum" aria-hidden="true" />
                          <span className="truncate">{e.to_email}</span>
                        </span>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </div>
                      <p className="mt-1 truncate text-sm font-extrabold text-ink">{e.subject}</p>
                      <p className="mt-1 flex items-center justify-between gap-2 text-[11px] text-ink/45">
                        <span className="truncate font-mono">{e.template || 'email'}</span>
                        <span className="shrink-0">{formatDateTime(e.created_at, 'America/Sao_Paulo').replace(',', '')}</span>
                      </p>
                    </Link>
                  </li>
                );
              })}
            </ul>

            {selected && (
              <section className="card flex min-h-[520px] flex-col overflow-hidden" data-testid="dev-email-preview">
                <div className="border-b border-ink/6 px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-base font-extrabold text-ink" data-testid="dev-email-subject">{selected.subject}</p>
                      <p className="mt-0.5 text-xs text-ink/50">
                        Para <strong className="text-ink/70">{selected.to_email}</strong> · template{' '}
                        <code className="font-mono text-ink/60">{selected.template}</code> · provedor{' '}
                        <code className="font-mono text-ink/60">{selected.provider}</code>
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink/40">
                        Registrado em {formatDateTime(selected.created_at, 'America/Sao_Paulo').replace(',', '')}
                      </p>
                    </div>
                    <Badge tone={(STATUS_META[selected.status] ?? STATUS_META.dev).tone}>
                      {(STATUS_META[selected.status] ?? STATUS_META.dev).label}
                    </Badge>
                  </div>
                  {selected.error && (
                    <p className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                      <MailWarning size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                      <span className="break-words font-mono">{selected.error}</span>
                    </p>
                  )}
                </div>
                <div className="border-b border-ink/6 bg-mist/50 px-5 py-2 text-[11px] font-semibold text-ink/45">
                  Pré-visualização do HTML (scripts bloqueados) — o conteúdo é renderizado em iframe isolado.
                </div>
                <iframe
                  title={`Pré-visualização: ${selected.subject}`}
                  srcDoc={selected.html}
                  sandbox=""
                  className="min-h-[460px] w-full flex-1 border-0 bg-white"
                  data-testid="dev-email-iframe"
                />
                {selected.text_content && (
                  <details className="border-t border-ink/6 bg-mist/40 px-5 py-3">
                    <summary className="cursor-pointer text-xs font-bold text-ink/55">Ver versão em texto puro</summary>
                    <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-ink/65">
                      {selected.text_content}
                    </pre>
                  </details>
                )}
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
