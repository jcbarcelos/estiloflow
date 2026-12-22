'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { isNextRedirect, runFormAction } from '@/lib/actions';
import { asaasMode } from '@/lib/asaas';
import { getOrCreatePendingInvoice, payMockInvoice } from '@/lib/billing';
import { AppError, extractErrorCode, withNotice } from '@/lib/errors';
import { requireOwnerAction } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/validation';

const BASE = '/painel/assinatura';

function revalidateBilling(invoiceId?: string) {
  revalidatePath(BASE);
  revalidatePath('/painel');
  if (invoiceId) revalidatePath(`${BASE}/pagar/${invoiceId}`);
}

/** Troca o plano da assinatura (RPC valida plano ativo e vínculo do proprietário). */
export async function changePlanAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    await requireOwnerAction({ allowBlocked: true });
    const slug = String(formData.get('plan_slug') ?? '').trim();
    if (!/^[a-z0-9-]{2,40}$/.test(slug)) throw new AppError('PLANO_INVALIDO');

    const supabase = await createClient();
    const { error } = await supabase.rpc('change_my_plan', { p_plan_slug: slug });
    if (error) throw error;
    revalidateBilling();
    return 'plano-alterado';
  });
}

/**
 * Gera (ou reaproveita) a cobrança do plano atual e leva o proprietário ao
 * checkout: página simulada no modo mock ou página do Asaas no modo real.
 */
export async function startPaymentAction(): Promise<void> {
  let target: string;
  try {
    const { estId } = await requireOwnerAction({ allowBlocked: true });
    const invoice = await getOrCreatePendingInvoice(estId);
    revalidateBilling(invoice.invoiceId);
    if (/^https?:\/\//i.test(invoice.checkoutUrl)) target = invoice.checkoutUrl;
    else if (invoice.checkoutUrl.startsWith('/') && !invoice.checkoutUrl.startsWith('//')) target = invoice.checkoutUrl;
    else target = `${BASE}/pagar/${invoice.invoiceId}`;
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    redirect(withNotice(BASE, 'erro', extractErrorCode(e)));
  }
  redirect(target);
}

/** Confirma o pagamento no checkout simulado (apenas modo mock). */
export async function payMockAction(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const fallback = isUuid(id) ? `${BASE}/pagar/${id}` : BASE;
  await runFormAction(fallback, async () => {
    const { estId } = await requireOwnerAction({ allowBlocked: true });
    if (!isUuid(id)) throw new AppError('FATURA_NAO_ENCONTRADA');
    if (asaasMode() !== 'mock') throw new AppError('OPERACAO_NAO_PERMITIDA');
    await payMockInvoice(id, estId);
    revalidateBilling(id);
    return { ok: 'pagamento-confirmado', path: BASE };
  });
}
