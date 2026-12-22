import { AppError } from './errors';
import { createAdminClient } from './supabase/admin';

export type AsaasMode = 'mock' | 'asaas';

/**
 * Em desenvolvimento, sem chave configurada, usamos o checkout simulado.
 * Em produção o modo real é obrigatório (sem chave, a cobrança falha com
 * mensagem clara em vez de liberar acesso indevidamente).
 */
export function asaasMode(): AsaasMode {
  if (process.env.ASAAS_MODE === 'mock') return 'mock';
  if (process.env.ASAAS_API_KEY) return 'asaas';
  return process.env.NODE_ENV === 'production' ? 'asaas' : 'mock';
}

function baseUrl(): string {
  return (process.env.ASAAS_BASE_URL ?? 'https://api.asaas.com/v3').replace(/\/+$/, '');
}

async function asaasFetch<T>(path: string, init: { method: string; body?: unknown }): Promise<T> {
  const apiKey = process.env.ASAAS_API_KEY;
  if (!apiKey) {
    console.error('[asaas] ASAAS_API_KEY não configurada');
    throw new AppError('PAGAMENTO_INDISPONIVEL');
  }
  let res: Response;
  try {
    res = await fetch(`${baseUrl()}${path}`, {
      method: init.method,
      headers: {
        access_token: apiKey,
        'Content-Type': 'application/json',
        'User-Agent': 'EstiloFlow',
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
    });
  } catch (e) {
    console.error('[asaas] erro de rede', e);
    throw new AppError('PAGAMENTO_INDISPONIVEL');
  }
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    console.error('[asaas] resposta de erro', res.status, text.slice(0, 600));
    throw new AppError('PAGAMENTO_INDISPONIVEL');
  }
  return json as T;
}

export interface AsaasCustomerInput {
  establishmentId: string;
  subscriptionId: string;
  name: string;
  email: string;
  document: string;
  phone: string;
}

export async function ensureAsaasCustomer(input: AsaasCustomerInput, existingCustomerId?: string | null): Promise<string> {
  if (existingCustomerId) return existingCustomerId;
  const created = await asaasFetch<{ id: string }>('/customers', {
    method: 'POST',
    body: {
      name: input.name,
      email: input.email,
      cpfCnpj: input.document,
      mobilePhone: input.phone,
      externalReference: input.establishmentId,
      notificationDisabled: false,
    },
  });
  if (!created?.id) throw new AppError('PAGAMENTO_INDISPONIVEL');
  const admin = createAdminClient();
  await admin.from('subscriptions').update({ asaas_customer_id: created.id }).eq('id', input.subscriptionId);
  return created.id;
}

export interface AsaasPayment {
  id: string;
  status: string;
  invoiceUrl: string | null;
  bankSlipUrl?: string | null;
  value?: number;
  dueDate?: string;
}

export async function createAsaasPixPayment(input: {
  customerId: string;
  valueCents: number;
  dueDate: string;
  description: string;
  externalReference: string;
}): Promise<AsaasPayment> {
  const payment = await asaasFetch<AsaasPayment>('/payments', {
    method: 'POST',
    body: {
      customer: input.customerId,
      billingType: 'PIX',
      dueDate: input.dueDate,
      value: Number((input.valueCents / 100).toFixed(2)),
      description: input.description,
      externalReference: input.externalReference,
    },
  });
  if (!payment?.id) throw new AppError('PAGAMENTO_INDISPONIVEL');
  return payment;
}

export async function getAsaasPixQrCode(paymentId: string): Promise<{ encodedImage: string | null; payload: string | null; expirationDate: string | null }> {
  try {
    const res = await asaasFetch<{ encodedImage?: string; payload?: string; expirationDate?: string }>(
      `/payments/${paymentId}/pixQrCode`,
      { method: 'GET' },
    );
    return { encodedImage: res.encodedImage ?? null, payload: res.payload ?? null, expirationDate: res.expirationDate ?? null };
  } catch {
    return { encodedImage: null, payload: null, expirationDate: null };
  }
}
