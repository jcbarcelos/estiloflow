import { NextResponse, type NextRequest } from 'next/server';
import { AppError, extractErrorCode } from '@/lib/errors';
import { createAdminClient } from '@/lib/supabase/admin';
import { isUuid } from '@/lib/validation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface AsaasWebhookBody {
  id?: string;
  event?: string;
  payment?: {
    id?: string;
    externalReference?: string | null;
    status?: string;
    value?: number;
    dueDate?: string;
    paymentDate?: string | null;
    clientPaymentDate?: string | null;
  };
}

/**
 * Webhook do Asaas. Autenticação pelo header `asaas-access-token`, idempotência
 * por `event.id` na tabela asaas_webhook_events e confirmação de pagamento
 * somente no servidor (nunca a partir do frontend).
 */
export async function POST(request: NextRequest) {
  const expected = process.env.ASAAS_WEBHOOK_TOKEN ?? '';
  if (!expected) {
    console.error('[asaas webhook] ASAAS_WEBHOOK_TOKEN não configurado');
    return NextResponse.json({ ok: false, code: 'WEBHOOK_NAO_CONFIGURADO' }, { status: 503 });
  }
  const provided = request.headers.get('asaas-access-token') ?? '';
  if (provided !== expected) {
    return NextResponse.json({ ok: false, code: 'SEM_PERMISSAO' }, { status: 401 });
  }

  let body: AsaasWebhookBody;
  try {
    body = (await request.json()) as AsaasWebhookBody;
  } catch {
    return NextResponse.json({ ok: false, code: 'DADOS_INVALIDOS' }, { status: 400 });
  }
  const eventId = String(body.id ?? '').trim();
  const eventType = String(body.event ?? '').trim();
  if (!eventId || !eventType) return NextResponse.json({ ok: false, code: 'DADOS_INVALIDOS' }, { status: 400 });

  const admin = createAdminClient();

  // Idempotência: insere o evento; se já existir e já tiver sido processado, encerra.
  const { error: insertError } = await admin
    .from('asaas_webhook_events')
    .insert({ event_id: eventId, event_type: eventType, payload: body });
  if (insertError) {
    const { data: existing } = await admin
      .from('asaas_webhook_events')
      .select('event_id, processed_at')
      .eq('event_id', eventId)
      .maybeSingle();
    if (existing?.processed_at) {
      return NextResponse.json({ ok: true, duplicated: true });
    }
    if (!existing) {
      console.error('[asaas webhook] falha ao registrar evento', insertError.message);
      return NextResponse.json({ ok: false, code: 'DADOS_INVALIDOS' }, { status: 500 });
    }
  }

  try {
    const payment = body.payment ?? {};
    let invoiceId: string | null = null;

    if (payment.id) {
      const { data: byPayment } = await admin
        .from('billing_invoices')
        .select('id, establishment_id, status')
        .eq('asaas_payment_id', payment.id)
        .maybeSingle();
      if (byPayment) invoiceId = byPayment.id as string;
    }
    if (!invoiceId && payment.externalReference && isUuid(payment.externalReference)) {
      const { data: byRef } = await admin
        .from('billing_invoices')
        .select('id, establishment_id, status')
        .eq('id', payment.externalReference)
        .maybeSingle();
      if (byRef) invoiceId = byRef.id as string;
    }

    if (!invoiceId) {
      // Evento de outro tipo (ex.: cliente criado, transferência): apenas registra.
      await admin
        .from('asaas_webhook_events')
        .update({ processed_at: new Date().toISOString() })
        .eq('event_id', eventId);
      return NextResponse.json({ ok: true, ignored: true });
    }

    const { data: invoice } = await admin
      .from('billing_invoices')
      .select('id, establishment_id, status')
      .eq('id', invoiceId)
      .single();
    if (!invoice) throw new AppError('FATURA_NAO_ENCONTRADA');

    if (eventType === 'PAYMENT_RECEIVED' || eventType === 'PAYMENT_CONFIRMED') {
      const { error: payError } = await admin.rpc('apply_invoice_payment', { p_invoice_id: invoiceId });
      if (payError) throw payError;
      const { error: refreshError } = await admin.rpc('refresh_subscription_status', {
        p_establishment_id: invoice.establishment_id,
      });
      if (refreshError) throw refreshError;
    } else if (eventType === 'PAYMENT_OVERDUE') {
      if (invoice.status === 'pending') {
        await admin.from('billing_invoices').update({ status: 'overdue' }).eq('id', invoiceId).eq('status', 'pending');
      }
      const { error: refreshError } = await admin.rpc('refresh_subscription_status', {
        p_establishment_id: invoice.establishment_id,
      });
      if (refreshError) throw refreshError;
    } else if (eventType === 'PAYMENT_DELETED' || eventType === 'PAYMENT_REFUNDED') {
      // Estorno/cancelamento não remove acesso já concedido automaticamente; apenas registra.
    }

    await admin
      .from('asaas_webhook_events')
      .update({ processed_at: new Date().toISOString(), error: null })
      .eq('event_id', eventId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    const code = extractErrorCode(e);
    const message = e instanceof Error ? e.message : String(e);
    await admin
      .from('asaas_webhook_events')
      .update({ error: `${code}: ${message}`.slice(0, 900) })
      .eq('event_id', eventId);
    console.error('[asaas webhook] erro ao processar', eventId, eventType, message);
    return NextResponse.json({ ok: false, code }, { status: 500 });
  }
}
