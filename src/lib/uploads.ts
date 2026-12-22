import { AppError } from './errors';
import { createAdminClient } from './supabase/admin';

const MAX_BYTES = 4 * 1024 * 1024;
const MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

/**
 * Envia uma imagem de identidade visual para o bucket público `branding`.
 * Sempre chamada no servidor, depois de validar que o usuário é membro do
 * estabelecimento dono do caminho. O caminho começa pelo establishment_id.
 */
export async function uploadBrandingImage(
  file: unknown,
  estId: string,
  kind: 'logo' | 'cover' | 'professional',
): Promise<string> {
  if (!(file instanceof File) || file.size === 0) throw new AppError('ARQUIVO_INVALIDO');
  if (file.size > MAX_BYTES) throw new AppError('TAMANHO_EXCEDIDO');
  const ext = MIME_EXT[file.type];
  if (!ext) throw new AppError('ARQUIVO_INVALIDO');

  const admin = createAdminClient();
  const buffer = Buffer.from(await file.arrayBuffer());
  const path = `${estId}/${kind}-${Date.now()}.${ext}`;
  const { error } = await admin.storage.from('branding').upload(path, buffer, {
    contentType: file.type,
    upsert: true,
    cacheControl: '31536000',
  });
  if (error) {
    console.error('[upload] falha no storage', error.message);
    throw new AppError('ARQUIVO_INVALIDO');
  }
  const { data } = admin.storage.from('branding').getPublicUrl(path);
  return data.publicUrl;
}
