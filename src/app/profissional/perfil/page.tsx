import { Clock, Mail, Scissors } from 'lucide-react';
import { PageHeader, SectionCard, Badge } from '@/components/ui';
import { requireProfessionalPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { WEEKDAY_SHORT } from '@/lib/datetime';
import { ProfileForm } from './profile-form';

export const metadata = { title: 'Meu perfil' };

export default async function PerfilPage() {
  const { estId, professionalId } = await requireProfessionalPage();
  const supabase = await createClient();

  const [profRes, svcRes, shiftsRes] = await Promise.all([
    supabase.from('professionals').select('id,first_name,last_name,email,whatsapp,bio,photo_url,color').eq('id', professionalId).single(),
    supabase.from('professional_services').select('service_id').eq('professional_id', professionalId),
    supabase
      .from('professional_shifts')
      .select('weekday,starts_at,ends_at,break_start,break_end')
      .eq('professional_id', professionalId)
      .order('weekday')
      .order('starts_at'),
  ]);
  const prof = profRes.data;
  if (!prof) return null;

  const serviceIds = ((svcRes.data ?? []) as { service_id: string }[]).map((r) => r.service_id);
  const { data: services } = serviceIds.length
    ? await supabase.from('services').select('id,name').eq('establishment_id', estId).in('id', serviceIds).order('name')
    : { data: [] as { id: string; name: string }[] };

  const shifts = (shiftsRes.data ?? []) as Array<{
    weekday: number;
    starts_at: string;
    ends_at: string;
    break_start: string | null;
    break_end: string | null;
  }>;
  const hm = (t: string | null) => (t ? t.slice(0, 5) : '');

  return (
    <div data-testid="pro-profile">
      <PageHeader
        eyebrow="Modo profissional"
        title="Meu perfil"
        subtitle="Estes dados aparecem na página pública do estabelecimento e ajudam seus clientes a conhecer você. Você pode editar tudo aqui, a qualquer momento."
      />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_0.6fr]">
        <SectionCard title="Dados pessoais e apresentação" description="Nome, sobrenome, foto, WhatsApp e biografia são editáveis por você.">
          <ProfileForm
            prof={{
              first_name: prof.first_name,
              last_name: prof.last_name,
              whatsapp: prof.whatsapp,
              bio: prof.bio,
              photo_url: prof.photo_url,
              email: prof.email,
            }}
          />
        </SectionCard>

        <div className="space-y-6">
          <SectionCard title="Serviços habilitados" description="Definidos pelo proprietário.">
            {!services || services.length === 0 ? (
              <p className="text-sm text-ink/50">Nenhum serviço habilitado ainda.</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {(services as { id: string; name: string }[]).map((s) => (
                  <li key={s.id} className="inline-flex items-center gap-1.5 rounded-full bg-plum/8 px-3 py-1.5 text-xs font-bold text-plum">
                    <Scissors size={12} aria-hidden="true" /> {s.name}
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Meus turnos" description="Horários definidos pelo proprietário.">
            {shifts.length === 0 ? (
              <p className="flex items-start gap-2 text-sm text-ink/55">
                <Clock size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                Você ainda não tem turnos. Peça ao proprietário para configurar seus dias e horários de atendimento.
              </p>
            ) : (
              <ul className="space-y-2">
                {shifts.map((s, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-2 text-sm">
                    <Badge tone="neutral" className="w-10 justify-center">{WEEKDAY_SHORT[s.weekday]}</Badge>
                    <span className="font-semibold text-ink">
                      {hm(s.starts_at)}–{hm(s.ends_at)}
                    </span>
                    {s.break_start && s.break_end && (
                      <span className="text-xs text-ink/50">pausa {hm(s.break_start)}–{hm(s.break_end)}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-ink/45">
            <Mail size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            Seu e-mail de login é usado apenas para acesso e convites. Precisa mudar? Solicite ao proprietário.
          </p>
        </div>
      </div>
    </div>
  );
}
