import { redirect } from 'next/navigation';
import { getMyContext } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { tenantThemeStyle } from '@/lib/theme';
import { ProShell } from '@/components/shells/ProShell';
import { fullName } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function ProfissionalLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getMyContext();
  if (!ctx) redirect('/entrar?next=%2Fprofissional');
  const membership = ctx.memberships.find((m) => m.role === 'professional' && m.professional_id);
  if (!membership || !membership.professional_id) {
    if (ctx.memberships.some((m) => m.role === 'owner')) redirect('/painel');
    if (ctx.platform_admin) redirect('/admin');
    redirect('/cliente');
  }

  const supabase = await createClient();
  const [estRes, profRes] = await Promise.all([
    supabase
      .from('establishments')
      .select('id,name,slug,logo_url,primary_color,secondary_color,background_color')
      .eq('id', membership.establishment_id)
      .maybeSingle(),
    supabase
      .from('professionals')
      .select('id,first_name,last_name,photo_url')
      .eq('id', membership.professional_id)
      .maybeSingle(),
  ]);
  if (!estRes.data) redirect('/entrar');
  const est = estRes.data;
  const prof = profRes.data;

  return (
    <ProShell
      est={{ name: est.name, logo_url: est.logo_url }}
      professionalName={prof ? fullName(prof.first_name, prof.last_name) : (ctx.email ?? 'Profissional')}
      photoUrl={prof?.photo_url ?? null}
      access={membership.access}
      themeStyle={tenantThemeStyle(est)}
    >
      {children}
    </ProShell>
  );
}
