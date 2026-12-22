import { redirect } from 'next/navigation';
import { getMyContext } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { tenantThemeStyle } from '@/lib/theme';
import { OwnerShell } from '@/components/shells/OwnerShell';

export const dynamic = 'force-dynamic';

export default async function PainelLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getMyContext();
  if (!ctx) redirect('/entrar?next=%2Fpainel');
  const membership = ctx.memberships.find((m) => m.role === 'owner');
  if (!membership) {
    if (ctx.memberships.some((m) => m.role === 'professional')) redirect('/profissional');
    if (ctx.platform_admin) redirect('/admin');
    redirect('/cliente');
  }

  const supabase = await createClient();
  const { data: est } = await supabase
    .from('establishments')
    .select('id,name,slug,logo_url,is_published,onboarding_completed_at,timezone,primary_color,secondary_color,background_color')
    .eq('id', membership.establishment_id)
    .maybeSingle();
  if (!est) redirect('/entrar');

  return (
    <OwnerShell est={est} access={membership.access} userEmail={ctx.email} themeStyle={tenantThemeStyle(est)}>
      {children}
    </OwnerShell>
  );
}
