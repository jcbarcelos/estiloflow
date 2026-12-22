import { NextResponse, type NextRequest } from 'next/server';
import { ensureRenewalInvoices } from '@/lib/billing';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Job diário de cobrança (chamado por cron da Vercel/Cloudflare com
 * Authorization: Bearer CRON_SECRET). Atualiza os estados das assinaturas
 * (teste → tolerância → bloqueio após 2 dias) e gera faturas de renovação.
 */
async function run(request: NextRequest) {
  const secret = process.env.CRON_SECRET ?? '';
  const auth = request.headers.get('authorization') ?? '';
  const isVercelCron = request.headers.get('user-agent')?.includes('vercel-cron') ?? false;
  if (!secret) {
    return NextResponse.json({ ok: false, code: 'CRON_NAO_CONFIGURADO' }, { status: 503 });
  }
  if (auth !== `Bearer ${secret}` && !(isVercelCron && process.env.VERCEL === '1')) {
    return NextResponse.json({ ok: false, code: 'SEM_PERMISSAO' }, { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const { data: refreshed, error } = await admin.rpc('refresh_all_subscription_statuses');
    if (error) throw error;
    const invoices = await ensureRenewalInvoices();
    return NextResponse.json({ ok: true, refreshed: refreshed ?? 0, invoices });
  } catch (e) {
    console.error('[cron billing] erro', e);
    return NextResponse.json({ ok: false, code: 'DADOS_INVALIDOS' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  return run(request);
}

export async function POST(request: NextRequest) {
  return run(request);
}
