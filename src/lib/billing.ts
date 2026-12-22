import { asaasMode, createAsaasPixPayment, ensureAsaasCustomer } from './asaas';
import { todayKey } from './datetime';
import { billingReminderTemplate } from './email-templates';
import { sendEmail } from './email';
import { AppError } from './errors';
import { formatBRL } from './format';
import { appUrl } from './app-url';
import { createAdminClient } from './supabase/admin';

export interface InvoiceResult {
  invoiceId: string;
  checkoutUrl: string;
  mock: boolean;
  reused: boolean;
}

interface BillingContext {
  est: { id: string; name: string; email: string; document: string; phone: string; timezone: string; plan_id: string };
  sub: { id: string; plan_id: string; asaas_customer_id: string | null; current_period_end: string | null };
  plan: { id: string; name: string; price_cents: number };
}

async function loadBillingContext(estId: string): Promise<BillingContext> {
  const admin = createAdminClient();
  const { data: est } = await admin
    .from('establishments')
    .select('id,name,email,document,phone,timezone,plan_id')
    .eq('id', estId)
    .single();
  if (!est) throw new AppError('NAO_ENCONTRADO');
  const { data: sub } = await admin
    .from('subscriptions')
    .select('id,plan_id,asaas_customer_id,current_period_end')
    .eq('establishment_id', estId)
    .maybeSingle();
  if (!sub) throw new AppError('NAO_ENCONTRADO');
  const { data: plan } = await admin.from('plans').select('id,name,price_cents').eq('id', sub.plan_id).single();
  if (!plan) throw new AppError('PLANO_INVALIDO');
  return { est, sub, plan };
}

/**
 * Cria uma fatura avulsa para o plano atual. Em modo mock o checkout é uma
 * página interna simulada; em modo Asaas cria a cobrança PIX e retorna o link.
 */
export async function createInvoiceForEstablishment(
  estId: string,
  opts: { description?: string } = {},
): Promise<InvoiceResult> {
  const admin = createAdminClient();
  const { est, sub, plan } = await loadBillingContext(estId);
  const dueDate = todayKey(est.timezone);
  const description = opts.description ?? `Assinatura ${plan.name} — ${est.name}`;
  const mock = asaasMode() === 'mock';

  const { data: inv, error } = await admin
    .from('billing_invoices')
    .insert({
      establishment_id: est.id,
      subscription_id: sub.id,
      plan_id: plan.id,
      description,
      amount_cents: plan.price_cents,
      status: 'pending',
      due_date: dueDate,
    })
    .select('id')
    .single();
  if (error || !inv) throw new AppError('DADOS_INVALIDOS');

  if (mock) {
    const checkoutUrl = `/painel/assinatura/pagar/${inv.id}`;
    await admin.from('billing_invoices').update({ checkout_url: checkoutUrl }).eq('id', inv.id);
    return { invoiceId: inv.id, checkoutUrl, mock: true, reused: false };
  }

  try {
    const customerId = await ensureAsaasCustomer(
      {
        establishmentId: est.id,
        subscriptionId: sub.id,
        name: est.name,
        email: est.email,
        document: est.document,
        phone: est.phone,
      },
      sub.asaas_customer_id,
    );
    const payment = await createAsaasPixPayment({
      customerId,
      valueCents: plan.price_cents,
      dueDate,
      description,
      externalReference: inv.id,
    });
    const checkoutUrl = payment.invoiceUrl ?? payment.bankSlipUrl ?? '';
    await admin
      .from('billing_invoices')
      .update({ asaas_payment_id: payment.id, checkout_url: checkoutUrl })
      .eq('id', inv.id);
    return { invoiceId: inv.id, checkoutUrl, mock: false, reused: false };
  } catch (e) {
    await admin.from('billing_invoices').update({ status: 'canceled' }).eq('id', inv.id);
    throw e;
  }
}

/** Reaproveita uma fatura pendente do plano atual ou cria uma nova. */
export async function getOrCreatePendingInvoice(estId: string): Promise<InvoiceResult> {
  const admin = createAdminClient();
  const { sub, plan } = await loadBillingContext(estId);
  const { data: pending } = await admin
    .from('billing_invoices')
    .select('id,checkout_url,asaas_payment_id')
    .eq('establishment_id', estId)
    .eq('status', 'pending')
    .eq('plan_id', plan.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (pending?.id) {
    if (asaasMode() === 'mock') {
      const checkoutUrl = pending.checkout_url ?? `/painel/assinatura/pagar/${pending.id}`;
      return { invoiceId: pending.id, checkoutUrl, mock: true, reused: true };
    }
    if (pending.asaas_payment_id && pending.checkout_url) {
      return { invoiceId: pending.id, checkoutUrl: pending.checkout_url, mock: false, reused: true };
    }
    // Fatura sem cobrança Asaas (ex.: criada antes de configurar a chave): cancela e recria.
    await admin.from('billing_invoices').update({ status: 'canceled' }).eq('id', pending.id);
  }
  void sub;
  return createInvoiceForEstablishment(estId);
}

/**
 * Gera faturas de renovação (ou da primeira cobrança ao fim do teste) para
 * assinaturas que vencem nas próximas 24h e ainda não têm fatura pendente.
 * Chamado pelo endpoint de cron com proteção por segredo.
 */
export async function ensureRenewalInvoices(): Promise<{ created: number; checked: number; errors: number }> {
  const admin = createAdminClient();
  const soon = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
  const { data: subs } = await admin
    .from('subscriptions')
    .select('id,establishment_id,status,trial_ends_at,current_period_end')
    .neq('status', 'canceled');

  let created = 0;
  let checked = 0;
  let errors = 0;
  for (const sub of subs ?? []) {
    const paidEnd = sub.current_period_end as string | null;
    const trialEnd = sub.trial_ends_at as string | null;
    const due = paidEnd && (!trialEnd || paidEnd >= trialEnd) ? paidEnd : trialEnd;
    if (!due || due > soon) continue;
    checked += 1;
    try {
      const { data: pending } = await admin
        .from('billing_invoices')
        .select('id')
        .eq('establishment_id', sub.establishment_id)
        .eq('status', 'pending')
        .limit(1)
        .maybeSingle();
      if (pending) continue;
      const result = await createInvoiceForEstablishment(sub.establishment_id);
      created += 1;
      const { est, plan } = await loadBillingContext(sub.establishment_id);
      await sendEmail({
        to: est.email,
        template: 'billing',
        content: billingReminderTemplate({
          establishmentName: est.name,
          planName: plan.name,
          amountLabel: formatBRL(plan.price_cents),
          dueDateLabel: new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(new Date(`${todayKey(est.timezone)}T12:00:00Z`)),
          payUrl: result.checkoutUrl.startsWith('http') ? result.checkoutUrl : appUrl(result.checkoutUrl),
        }),
      });
    } catch (e) {
      errors += 1;
      console.error('[billing] falha ao gerar renovação', sub.establishment_id, e);
    }
  }
  return { created, checked, errors };
}

export async function payMockInvoice(invoiceId: string, estId: string): Promise<void> {
  if (asaasMode() !== 'mock') throw new AppError('OPERACAO_NAO_PERMITIDA');
  const admin = createAdminClient();
  const { data: inv } = await admin
    .from('billing_invoices')
    .select('id,establishment_id,status')
    .eq('id', invoiceId)
    .single();
  if (!inv || inv.establishment_id !== estId) throw new AppError('NAO_ENCONTRADO');
  const { error } = await admin.rpc('apply_invoice_payment', { p_invoice_id: invoiceId });
  if (error) throw error;
  await admin.rpc('refresh_subscription_status', { p_establishment_id: estId });
}
