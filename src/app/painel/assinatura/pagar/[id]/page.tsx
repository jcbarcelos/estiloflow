import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { SubmitButton } from '@/components/SubmitButton';
import { Badge, Notice, PageHeader, SectionCard, cn } from '@/components/ui';
import { asaasMode, getAsaasPixQrCode } from '@/lib/asaas';
import { formatDateKey, formatDateTime } from '@/lib/datetime';
import { noticeParams } from '@/lib/errors';
import { formatBRL } from '@/lib/format';
import { requireOwnerPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/validation';
import { payMockAction, startPaymentAction } from '../../actions';

export const metadata = { title: 'Pagamento da assinatura' };

interface InvoiceRow {
  id: string;
  description: string;
  amount_cents: number;
  status: 'pending' | 'paid' | 'overdue' | 'canceled';
  due_date: string;
  paid_at: string | null;
  period_start: string | null;
  period_end: string | null;
  checkout_url: string | null;
  asaas_payment_id: string | null;
  attempt: number;
  plan_id: string;
}

export default async function PagarFaturaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { estId, membership } = await requireOwnerPage({ allowBlocked: true });
  if (!isUuid(id)) notFound();
  const { error, ok } = noticeParams(sp);
  const tz = membership.establishment.timezone;
  const supabase = await createClient();

  const { data: invoiceData } = await supabase
    .from('billing_invoices')
    .select('id,description,amount_cents,status,due_date,paid_at,period_start,period_end,checkout_url,asaas_payment_id,attempt,plan_id')
    .eq('id', id)
    .eq('establishment_id', estId)
    .maybeSingle();
  if (!invoiceData) notFound();
  const invoice = invoiceData as InvoiceRow;

  const { data: planData } = await supabase.from('plans').select('name,price_cents,grace_days').eq('id', invoice.plan_id).maybeSingle();
  const plan = planData as { name: string; price_cents: number; grace_days: number } | null;

  const mock = asaasMode() === 'mock';
  const hasExternalCheckout = Boolean(invoice.checkout_url && /^https?:\/\//i.test(invoice.checkout_url));
  const qr = !mock && invoice.status === 'pending' && invoice.asaas_payment_id ? await getAsaasPixQrCode(invoice.asaas_payment_id) : null;

  return (
    <div data-testid="payment-page">
      <Link href="/painel/assinatura" className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-ink/55 hover:text-ink">
        <ArrowLeft size={14} aria-hidden="true" /> Voltar para assinatura
      </Link>

      <PageHeader
        eyebrow="Pagamento"
        title={invoice.status === 'paid' ? 'Pagamento confirmado' : 'Finalizar pagamento da assinatura'}
        subtitle="A liberação do acesso acontece automaticamente após a confirmação do pagamento pelo servidor."
      />

      <Notice error={error} ok={ok} className="mb-5" />

      <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
        {/* Resumo */}
        <SectionCard title="Resumo da cobrança">
          <dl className="space-y-3 text-sm">
            <div className="flex items-start justify-between gap-3">
              <dt className="text-ink/50">Descrição</dt>
              <dd className="text-right font-bold text-ink">{invoice.description}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-ink/50">Plano</dt>
              <dd className="font-bold text-ink">{plan?.name ?? membership.access.plan_name}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-ink/50">Valor</dt>
              <dd className="font-display text-2xl font-semibold text-ink" data-testid="invoice-amount">{formatBRL(invoice.amount_cents)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-ink/50">Vencimento</dt>
              <dd className="font-semibold text-ink">{formatDateKey(invoice.due_date, { day: '2-digit', month: 'long', year: 'numeric' })}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-ink/50">Situação</dt>
              <dd>
                {invoice.status === 'paid' ? (
                  <Badge tone="sage"><CheckCircle2 size={11} aria-hidden="true" /> Paga</Badge>
                ) : invoice.status === 'pending' ? (
                  <Badge tone="amber">Aguardando pagamento</Badge>
                ) : invoice.status === 'overdue' ? (
                  <Badge tone="red">Vencida</Badge>
                ) : (
                  <Badge tone="neutral">Cancelada</Badge>
                )}
              </dd>
            </div>
            {invoice.paid_at && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink/50">Pago em</dt>
                <dd className="font-semibold text-ink">{formatDateTime(invoice.paid_at, tz).replace(',', '')}</dd>
              </div>
            )}
            {invoice.period_start && invoice.period_end && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink/50">Novo período</dt>
                <dd className="font-semibold text-ink">
                  {formatDateKey(invoice.period_start, { day: '2-digit', month: '2-digit', year: 'numeric' })} a{' '}
                  {formatDateKey(invoice.period_end, { day: '2-digit', month: '2-digit', year: 'numeric' })}
                </dd>
              </div>
            )}
          </dl>
          <div className="mt-5 flex items-start gap-2.5 rounded-xl bg-mist px-4 py-3 text-xs leading-relaxed text-ink/55">
            <ShieldCheck size={16} className="mt-0.5 shrink-0 text-sage" aria-hidden="true" />
            <span>
              Ao confirmar o pagamento, sua assinatura é renovada por mais 1 mês e o acesso é liberado imediatamente. Seus dados
              nunca são apagados, mesmo em caso de atraso.
            </span>
          </div>
        </SectionCard>

        {/* Pagamento */}
        <SectionCard
          title={mock ? 'Checkout simulado (desenvolvimento)' : 'Pagamento via Pix'}
          description={
            mock
              ? 'Ambiente de desenvolvimento: nenhuma cobrança real é feita. Use o botão para simular a confirmação do pagamento.'
              : 'Escaneie o QR Code ou use o copia e cola no aplicativo do seu banco. A confirmação é feita automaticamente pelo Asaas.'
          }
        >
          {invoice.status === 'paid' && (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-sage/25 bg-sage/10 px-5 py-8 text-center" data-testid="invoice-paid-state">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-sage text-white">
                <CheckCircle2 size={24} aria-hidden="true" />
              </span>
              <p className="text-base font-extrabold text-ink">Este pagamento já foi confirmado</p>
              <p className="max-w-sm text-sm leading-relaxed text-ink/60">
                Sua assinatura está ativa. Se o painel ainda mostrar bloqueio, aguarde alguns segundos e atualize a página.
              </p>
              <Link href="/painel" className="btn-primary mt-1">Ir para o painel</Link>
            </div>
          )}

          {invoice.status === 'canceled' && (
            <div className="rounded-2xl border border-ink/10 bg-mist/60 px-5 py-6 text-sm text-ink/60" data-testid="invoice-canceled-state">
              <p className="flex items-center gap-2 font-bold text-ink">
                <AlertTriangle size={16} className="text-amber-600" aria-hidden="true" /> Esta cobrança foi cancelada
              </p>
              <p className="mt-1.5 leading-relaxed">
                Isso costuma acontecer quando o plano foi alterado ou uma nova cobrança foi gerada. Volte para a página de assinatura
                e gere uma nova cobrança do plano atual.
              </p>
              <Link href="/painel/assinatura" className="btn-secondary btn-sm mt-4">Voltar para assinatura</Link>
            </div>
          )}

          {invoice.status !== 'paid' && invoice.status !== 'canceled' && mock && (
            <div className="space-y-4" data-testid="mock-checkout">
              <div className="rounded-2xl border border-dashed border-amber-300 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
                <strong>Modo simulado:</strong> o Asaas não está configurado neste ambiente (ou <code>ASAAS_MODE=mock</code>). Ao
                confirmar abaixo, o sistema aplica o pagamento como se o webhook tivesse sido recebido, renova a assinatura e libera o
                acesso.
              </div>
              <div className="flex items-center gap-3 rounded-2xl bg-mist/70 px-4 py-3.5">
                <QrCode size={28} className="shrink-0 text-plum" aria-hidden="true" />
                <div className="min-w-0 text-xs leading-relaxed text-ink/55">
                  <p className="font-bold text-ink">Pix simulado</p>
                  <p>Valor: {formatBRL(invoice.amount_cents)} · {invoice.description}</p>
                </div>
              </div>
              <form action={payMockAction} data-testid="mock-pay-form">
                <input type="hidden" name="id" value={invoice.id} />
                <SubmitButton pendingLabel="Confirmando pagamento…" className="w-full justify-center" data-testid="mock-pay-submit">
                  <CreditCard size={16} aria-hidden="true" /> Confirmar pagamento simulado
                </SubmitButton>
              </form>
            </div>
          )}

          {invoice.status !== 'paid' && invoice.status !== 'canceled' && !mock && (
            <div className="space-y-4" data-testid="real-checkout">
              {qr?.encodedImage && (
                <div className="flex flex-col items-center rounded-2xl border border-ink/8 bg-white p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qr.encodedImage.startsWith('data:') ? qr.encodedImage : `data:image/png;base64,${qr.encodedImage}`}
                    alt="QR Code Pix para pagamento da assinatura"
                    className="h-52 w-52 object-contain"
                  />
                  {qr.expirationDate && (
                    <p className="mt-2 text-xs text-ink/50">QR Code válido até {qr.expirationDate}</p>
                  )}
                </div>
              )}

              {qr?.payload && (
                <div>
                  <label htmlFor="pix-payload" className="label">Pix copia e cola</label>
                  <textarea
                    id="pix-payload"
                    readOnly
                    rows={3}
                    value={qr.payload}
                    className="input resize-none break-all font-mono text-[11px]"
                  />
                  <p className="hint mt-1 flex items-center gap-1">
                    <Copy size={12} aria-hidden="true" /> Selecione o texto acima e copie para pagar no app do seu banco.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {hasExternalCheckout && (
                  <a href={invoice.checkout_url as string} target="_blank" rel="noreferrer" className="btn-primary" data-testid="external-checkout-link">
                    Abrir página de pagamento <ExternalLink size={15} aria-hidden="true" />
                  </a>
                )}
                {!invoice.asaas_payment_id && (
                  <form action={startPaymentAction} data-testid="generate-charge-form">
                    <SubmitButton pendingLabel="Gerando cobrança…" data-testid="generate-charge-submit">
                      <RefreshCw size={15} aria-hidden="true" /> Gerar cobrança Pix
                    </SubmitButton>
                  </form>
                )}
                <Link href={`/painel/assinatura/pagar/${invoice.id}`} className="btn-secondary" data-testid="refresh-invoice">
                  <RefreshCw size={15} aria-hidden="true" /> Já paguei — atualizar status
                </Link>
              </div>

              {!invoice.asaas_payment_id && !hasExternalCheckout && (
                <p className="text-xs leading-relaxed text-ink/50">
                  Esta fatura ainda não possui cobrança Pix gerada no Asaas. Clique em <strong>Gerar cobrança Pix</strong> para criar
                  o QR Code. Faturas antigas sem cobrança são substituídas com segurança.
                </p>
              )}
              <p className="text-xs leading-relaxed text-ink/45">
                O pagamento pode levar alguns instantes para aparecer após a confirmação do banco. Atualize esta página para verificar.
              </p>
            </div>
          )}
        </SectionCard>
      </div>

      <p className={cn('mt-6 text-center text-[11px] text-ink/40')}>
        Em caso de dúvidas sobre a cobrança, entre em contato com o suporte informando o identificador da fatura{' '}
        <span className="font-mono">{invoice.id.slice(0, 8)}</span>.
      </p>
    </div>
  );
}
