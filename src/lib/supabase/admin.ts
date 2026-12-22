import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Cliente com service_role. Ignora RLS — use apenas no servidor e somente
 * depois de validar a autorização da operação. Nunca importe em componente
 * cliente nem exponha a chave.
 */
export function createAdminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('Supabase admin não configurado: defina SUPABASE_SERVICE_ROLE_KEY.');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
