import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowLeft, CalendarCheck2 } from 'lucide-react';
import { BrandMark } from '@/components/ui';
import { BookingWizard } from '@/components/public/BookingWizard';
import { createAnonClient, createClient } from '@/lib/supabase/server';
import { tenantThemeStyle } from '@/lib/theme';
import type { PublicEstablishment } from '@/lib/types';

export const dynamic = 'force-dynamic';

async function loadEstablishment(slug: string): Promise<PublicEstablishment | null> {
  try {
    const anon = createAnonClient();
    const { data } = await anon.rpc('get_public_establishment', { p_slug: slug });
    return (data as PublicEstablishment | null) ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const est = await loadEstablishment(slug);
  return { title: est ? `Agendar horário — ${est.name}` : 'Agendamento indisponível' };
}

export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ servico?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const est = await loadEstablishment(slug);

  if (!est) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-sand px-5 text-center">
        <BrandMark size={56} />
        <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight text-ink">Agendamento indisponível</h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-ink/60">
          Este estabelecimento não está aceitando agendamentos online neste momento. Se você já tem um horário marcado, use o
          link enviado por e-mail.
        </p>
        <Link href="/meus-agendamentos" className="btn-secondary mt-6">Meus agendamentos</Link>
      </div>
    );
  }

  let userEmail: string | null = null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    userEmail = data.user?.email ?? null;
  } catch {
    userEmail = null;
  }

  return (
    <div className="tenant-scope min-h-screen" style={{ ...tenantThemeStyle(est), backgroundColor: 'var(--t-bg)' }}>
      <header className="border-b border-ink/6 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href={`/e/${est.slug}`} className="inline-flex min-w-0 items-center gap-2.5 text-sm font-bold text-ink/65 hover:text-ink">
            <ArrowLeft size={16} aria-hidden="true" />
            {est.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={est.logo_url} alt="" className="h-8 w-8 rounded-xl object-cover" />
            ) : null}
            <span className="truncate">{est.name}</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--t-primary)' }}>
            <CalendarCheck2 size={14} aria-hidden="true" /> Agendamento online
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-7 sm:px-6 sm:py-10">
        <div className="mb-5">
          <p className="eyebrow" style={{ color: 'var(--t-primary)' }}>Agende seu horário</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink">Vamos marcar?</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-ink/55">
            Escolha o serviço, o profissional e o melhor horário. A confirmação chega no seu e-mail com um link para confirmar
            presença, remarcar ou cancelar.
          </p>
        </div>
        <BookingWizard est={est} initialServiceId={sp.servico} userEmail={userEmail} />
        <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-xs text-ink/40">
          <BrandMark size={18} /> Agendamento seguro com EstiloFlow
        </p>
      </main>
    </div>
  );
}
