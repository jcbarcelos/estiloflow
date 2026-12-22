'use server';

import { revalidatePath } from 'next/cache';
import { runFormAction } from '@/lib/actions';
import { requirePlatformAdminAction } from '@/lib/guards';
import { createAdminClient } from '@/lib/supabase/admin';

/** Recalcula o status de todas as assinaturas com base no relógio do servidor. */
export async function refreshStatusesAction(): Promise<void> {
  await runFormAction('/admin', async () => {
    await requirePlatformAdminAction();
    const admin = createAdminClient();
    const { error } = await admin.rpc('refresh_all_subscription_statuses');
    if (error) throw error;
    revalidatePath('/admin');
    revalidatePath('/admin/planos');
    return 'status-atualizado';
  });
}
