'use server';

import { revalidatePath } from 'next/cache';
import { runFormAction } from '@/lib/actions';
import { parseUnsubscribeToken } from '@/lib/campaigns';
import { AppError } from '@/lib/errors';
import { createAdminClient } from '@/lib/supabase/admin';

/** Confirma o descadastro de comunicações de marketing (link presente nos e-mails de campanha). */
export async function confirmUnsubscribeAction(formData: FormData): Promise<void> {
  const token = String(formData.get('t') ?? '');
  await runFormAction('/descadastrar', async () => {
    const clientId = parseUnsubscribeToken(token);
    if (!clientId) throw new AppError('DADOS_INVALIDOS');
    const admin = createAdminClient();
    const { data: updated, error } = await admin
      .from('clients')
      .update({ accepts_marketing: false })
      .eq('id', clientId)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!updated) throw new AppError('CLIENTE_NAO_ENCONTRADO');
    revalidatePath('/painel/crm');
    return { ok: 'descadastrado', path: '/descadastrar?ok=descadastrado' };
  });
}
