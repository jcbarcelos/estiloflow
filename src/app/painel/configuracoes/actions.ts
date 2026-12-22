'use server';

import { revalidatePath } from 'next/cache';
import { runFormAction } from '@/lib/actions';
import { DEFAULT_THEME, THEME_PRESETS } from '@/lib/colors';
import { AppError } from '@/lib/errors';
import { requireOwnerAction } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { uploadBrandingImage } from '@/lib/uploads';
import {
  isUuid,
  isValidEmail,
  isValidHexColor,
  isValidPhone,
  normalizeEmail,
  normalizePhone,
  parseIntSafe,
  slugify,
} from '@/lib/validation';

const BASE = '/painel/configuracoes';
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function revalidateConfig(slug?: string | null) {
  revalidatePath('/painel/configuracoes');
  revalidatePath('/painel/onboarding');
  revalidatePath('/painel');
  if (slug) revalidatePath(`/e/${slug}`);
}

function optionalText(formData: FormData, key: string, max: number): string | null {
  const v = String(formData.get(key) ?? '').trim();
  return v ? v.slice(0, max) : null;
}

function optionalUrl(formData: FormData, key: string): string | null {
  const v = String(formData.get(key) ?? '').trim();
  if (!v) return null;
  if (!/^https?:\/\/[^\s]+$/i.test(v)) throw new AppError('URL_INVALIDA');
  return v.slice(0, 500);
}

export async function updateEstablishmentAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const name = String(formData.get('name') ?? '').trim();
    const rawSlug = String(formData.get('slug') ?? '').trim().toLowerCase();
    const description = String(formData.get('description') ?? '').trim().slice(0, 1200);
    const email = normalizeEmail(String(formData.get('email') ?? ''));
    const rawPhone = String(formData.get('phone') ?? '').trim();
    const rawWhats = String(formData.get('whatsapp') ?? '').trim();
    const instagram = optionalText(formData, 'instagram', 120);
    const facebook = optionalText(formData, 'facebook', 120);
    const website = optionalUrl(formData, 'website');
    const mapUrl = optionalUrl(formData, 'map_url');
    const state = optionalText(formData, 'address_state', 2)?.toUpperCase() ?? null;
    const zip = optionalText(formData, 'address_zip', 9);

    if (name.length < 2 || name.length > 120) throw new AppError('NOME_ESTABELECIMENTO');
    const slug = rawSlug ? slugify(rawSlug) : '';
    if (!slug || !SLUG_RE.test(slug) || slug.length > 60) throw new AppError('SLUG_EM_USO');
    if (!isValidEmail(email)) throw new AppError('EMAIL_INVALIDO');
    if (!isValidPhone(rawPhone)) throw new AppError('TELEFONE_INVALIDO');
    if (rawWhats && !isValidPhone(rawWhats)) throw new AppError('TELEFONE_INVALIDO');
    if (state && !/^[A-Z]{2}$/.test(state)) throw new AppError('DADOS_INVALIDOS');

    const supabase = await createClient();
    const { data: before } = await supabase.from('establishments').select('slug').eq('id', estId).single();
    const { error } = await supabase
      .from('establishments')
      .update({
        name,
        slug,
        description,
        email,
        phone: normalizePhone(rawPhone),
        whatsapp: rawWhats ? normalizePhone(rawWhats) : null,
        instagram,
        facebook,
        website,
        map_url: mapUrl,
        address_street: optionalText(formData, 'address_street', 160),
        address_number: optionalText(formData, 'address_number', 20),
        address_complement: optionalText(formData, 'address_complement', 80),
        address_neighborhood: optionalText(formData, 'address_neighborhood', 80),
        address_city: optionalText(formData, 'address_city', 80),
        address_state: state,
        address_zip: zip,
      })
      .eq('id', estId);
    if (error) {
      if (error.code === '23505') throw new AppError('SLUG_EM_USO');
      throw error;
    }
    revalidateConfig(before?.slug as string | undefined);
    revalidateConfig(slug);
    return { ok: 'config-atualizada', path: `${BASE}?aba=dados` };
  });
}

export async function uploadLogoAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const file = formData.get('logo');
    const url = await uploadBrandingImage(file, estId, 'logo');
    const supabase = await createClient();
    const { data: est } = await supabase.from('establishments').update({ logo_url: url }).eq('id', estId).select('slug').maybeSingle();
    revalidateConfig(est?.slug as string | null);
    return 'logo-atualizado';
  });
}

export async function uploadCoverAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const file = formData.get('cover');
    const url = await uploadBrandingImage(file, estId, 'cover');
    const supabase = await createClient();
    const { data: est } = await supabase.from('establishments').update({ cover_url: url }).eq('id', estId).select('slug').maybeSingle();
    revalidateConfig(est?.slug as string | null);
    return 'capa-atualizada';
  });
}

export async function updateColorsAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const presets = [...THEME_PRESETS, DEFAULT_THEME] as Array<{ primary: string; secondary: string; background: string }>;
    const presetIndex = formData.get('preset');
    let primary: string;
    let secondary: string;
    let background: string;
    if (presetIndex !== null && presetIndex !== '') {
      const preset = presets[parseIntSafe(presetIndex, -1)];
      if (!preset) throw new AppError('DADOS_INVALIDOS');
      primary = preset.primary;
      secondary = preset.secondary;
      background = preset.background;
    } else {
      primary = String(formData.get('primary_color') ?? '').trim();
      secondary = String(formData.get('secondary_color') ?? '').trim();
      background = String(formData.get('background_color') ?? '').trim();
    }
    if (!isValidHexColor(primary) || !isValidHexColor(secondary) || !isValidHexColor(background)) {
      throw new AppError('COR_INVALIDA');
    }
    const supabase = await createClient();
    const { data: est } = await supabase
      .from('establishments')
      .update({ primary_color: primary.toUpperCase(), secondary_color: secondary.toUpperCase(), background_color: background.toUpperCase() })
      .eq('id', estId)
      .select('slug')
      .maybeSingle();
    revalidateConfig(est?.slug as string | null);
    return { ok: 'cores-atualizadas', path: `${BASE}?aba=marca` };
  });
}

export async function addPaymentMethodAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const name = String(formData.get('name') ?? '').trim();
    if (name.length < 2 || name.length > 40) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { count } = await supabase.from('payment_methods').select('id', { count: 'exact', head: true }).eq('establishment_id', estId);
    if ((count ?? 0) >= 20) throw new AppError('LIMITE_EXCEDIDO');
    const { error } = await supabase.from('payment_methods').insert({ establishment_id: estId, name, sort_order: (count ?? 0) + 1 });
    if (error) throw error;
    revalidateConfig();
    return { ok: 'forma-adicionada', path: `${BASE}?aba=dados` };
  });
}

export async function togglePaymentMethodAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const id = String(formData.get('id') ?? '');
    const active = formData.get('active') === '1';
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { error } = await supabase.from('payment_methods').update({ active }).eq('id', id).eq('establishment_id', estId);
    if (error) throw error;
    revalidateConfig();
    return { ok: 'forma-atualizada', path: `${BASE}?aba=dados` };
  });
}

export async function removePaymentMethodAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const id = String(formData.get('id') ?? '');
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { error } = await supabase.from('payment_methods').delete().eq('id', id).eq('establishment_id', estId);
    if (error) throw error;
    revalidateConfig();
    return { ok: 'forma-removida', path: `${BASE}?aba=dados` };
  });
}

/** Verifica se o estabelecimento tem o mínimo para ir ao ar. */
async function assertCanPublish(estId: string) {
  const supabase = await createClient();
  const [hours, svcs, profs, ps, shifts] = await Promise.all([
    supabase.from('business_hours').select('id', { count: 'exact', head: true }).eq('establishment_id', estId),
    supabase.from('services').select('id', { count: 'exact', head: true }).eq('establishment_id', estId).eq('active', true),
    supabase.from('professionals').select('id', { count: 'exact', head: true }).eq('establishment_id', estId).eq('active', true),
    supabase.from('professional_services').select('professional_id, professionals!inner(active)').eq('establishment_id', estId).eq('professionals.active', true),
    supabase.from('professional_shifts').select('professional_id').eq('establishment_id', estId),
  ]);
  const enabledProfs = new Set(((ps.data ?? []) as Array<{ professional_id: string }>).map((r) => r.professional_id));
  const shiftProfs = new Set(((shifts.data ?? []) as Array<{ professional_id: string }>).map((r) => r.professional_id));
  const ready = [...enabledProfs].some((p) => shiftProfs.has(p));
  if ((hours.count ?? 0) === 0 || (svcs.count ?? 0) === 0 || (profs.count ?? 0) === 0 || !ready) {
    throw new AppError('PUBLICACAO_INCOMPLETA');
  }
}

export async function togglePublishedAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction();
    const publish = formData.get('publish') === '1';
    const supabase = await createClient();
    if (publish) await assertCanPublish(estId);
    const { data: est, error } = await supabase
      .from('establishments')
      .update({ is_published: publish })
      .eq('id', estId)
      .select('slug')
      .single();
    if (error) throw error;
    revalidateConfig(est?.slug as string | undefined);
    return { ok: publish ? 'publicado' : 'despublicado', path: publish ? BASE : `${BASE}?aba=publicacao` };
  });
}

export async function completeOnboardingAction(): Promise<void> {
  await runFormAction('/painel/onboarding', async () => {
    const { estId } = await requireOwnerAction();
    const supabase = await createClient();
    const { error } = await supabase.from('establishments').update({ onboarding_completed_at: new Date().toISOString() }).eq('id', estId);
    if (error) throw error;
    revalidatePath('/painel');
    revalidatePath('/painel/onboarding');
    return { ok: 'onboarding-concluido', path: '/painel' };
  });
}

