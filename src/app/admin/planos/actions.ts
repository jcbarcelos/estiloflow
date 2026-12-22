'use server';

import { revalidatePath } from 'next/cache';
import { runFormAction } from '@/lib/actions';
import { AppError } from '@/lib/errors';
import { requirePlatformAdminAction } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import type { FeatureKey } from '@/lib/types';
import { isUuid, parseBRLToCents, parseIntSafe } from '@/lib/validation';

const BASE = '/admin/planos';
const FEATURE_KEYS: FeatureKey[] = ['finance', 'inventory', 'club', 'crm'];

export async function updatePlanAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    await requirePlatformAdminAction();
    const id = String(formData.get('id') ?? '');
    if (!isUuid(id)) throw new AppError('PLANO_INVALIDO');

    const name = String(formData.get('name') ?? '').trim();
    const description = String(formData.get('description') ?? '').trim();
    const price = parseBRLToCents(formData.get('price'));
    const trialDays = parseIntSafe(formData.get('trial_days'), -1);
    const graceDays = parseIntSafe(formData.get('grace_days'), -1);
    const sortOrder = parseIntSafe(formData.get('sort_order'), 0);
    const isActive = formData.get('is_active') === 'on' || formData.get('is_active') === 'true';

    if (name.length < 2 || name.length > 60) throw new AppError('NOME_INVALIDO');
    if (description.length > 400) throw new AppError('DADOS_INVALIDOS');
    if (price === null || price < 0 || price > 9_999_900) throw new AppError('VALOR_INVALIDO');
    if (!Number.isInteger(trialDays) || trialDays < 0 || trialDays > 365) throw new AppError('DADOS_INVALIDOS');
    if (!Number.isInteger(graceDays) || graceDays < 0 || graceDays > 30) throw new AppError('DADOS_INVALIDOS');
    if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 999) throw new AppError('DADOS_INVALIDOS');

    const features: Record<FeatureKey, boolean> = {
      finance: false,
      inventory: false,
      club: false,
      crm: false,
    };
    for (const key of FEATURE_KEYS) {
      features[key] = formData.get(`feature_${key}`) === 'on' || formData.get(`feature_${key}`) === 'true';
    }

    const supabase = await createClient();
    const { data: updated, error } = await supabase
      .from('plans')
      .update({
        name,
        description,
        price_cents: price,
        trial_days: trialDays,
        grace_days: graceDays,
        is_active: isActive,
        sort_order: sortOrder,
        features,
      })
      .eq('id', id)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!updated) throw new AppError('PLANO_INVALIDO');

    revalidatePath(BASE);
    revalidatePath('/admin');
    revalidatePath('/');
    revalidatePath('/cadastro');
    revalidatePath('/painel/assinatura');
    revalidatePath('/painel');
    return 'plano-atualizado';
  });
}
