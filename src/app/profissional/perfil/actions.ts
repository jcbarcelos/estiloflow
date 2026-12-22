'use server';

import { revalidatePath } from 'next/cache';
import { AppError, extractErrorCode } from '@/lib/errors';
import { requireProfessionalAction } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { uploadBrandingImage } from '@/lib/uploads';
import { isValidPhone, normalizePhone } from '@/lib/validation';
import type { ActionState } from '@/lib/types';

/** O profissional atualiza os próprios dados (nome, WhatsApp, bio e foto). */
export async function updateProfessionalProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const { estId, professionalId } = await requireProfessionalAction();
    const firstName = String(formData.get('first_name') ?? '').trim();
    const lastName = String(formData.get('last_name') ?? '').trim();
    const rawWhatsapp = String(formData.get('whatsapp') ?? '').trim();
    const bio = String(formData.get('bio') ?? '').trim();
    const photo = formData.get('photo');

    if (firstName.length < 2 || firstName.length > 60) throw new AppError('NOME_INVALIDO');
    if (lastName.length > 60) throw new AppError('NOME_INVALIDO');
    if (rawWhatsapp && !isValidPhone(rawWhatsapp)) throw new AppError('TELEFONE_INVALIDO');
    if (bio.length > 600) throw new AppError('DADOS_INVALIDOS');

    let photoUrl: string | null = null;
    if (photo instanceof File && photo.size > 0) {
      photoUrl = await uploadBrandingImage(photo, estId, 'professional');
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc('update_professional_self', {
      p_professional_id: professionalId,
      p_first_name: firstName,
      p_last_name: lastName,
      p_whatsapp: rawWhatsapp ? normalizePhone(rawWhatsapp) : null,
      p_bio: bio,
      p_photo_url: photoUrl,
    });
    if (error) throw error;

    revalidatePath('/profissional/perfil');
    revalidatePath('/profissional');
    revalidatePath('/profissional/agenda');
    revalidatePath('/profissional/fila');
    revalidatePath('/painel/equipe');
    return { ok: true, code: 'perfil-atualizado' };
  } catch (e) {
    return { ok: false, code: extractErrorCode(e) };
  }
}
