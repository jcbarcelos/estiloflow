import { createClient } from './supabase/server';
import type { MyContext } from './types';

export async function getMyContext(): Promise<MyContext | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;
    const { data } = await supabase.rpc('get_my_context');
    if (data) return data as MyContext;
    return { user_id: user.id, email: user.email ?? null, platform_admin: false, memberships: [] };
  } catch {
    return null;
  }
}

export function homePathForContext(ctx: MyContext | null): string {
  if (!ctx) return '/entrar';
  const owner = ctx.memberships.find((m) => m.role === 'owner');
  if (owner) return '/painel';
  const pro = ctx.memberships.find((m) => m.role === 'professional');
  if (pro) return '/profissional';
  if (ctx.platform_admin) return '/admin';
  return '/cliente';
}

export function safeNextPath(next: string | null | undefined, fallback: string): string {
  if (next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/api')) return next;
  return fallback;
}
