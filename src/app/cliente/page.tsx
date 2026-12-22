import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { CalendarDays, History, UserRound } from 'lucide-react';
import { Brand, Notice, PageHeader } from '@/components/ui';
import { LogoutButton } from '@/components/LogoutButton';
import { requireUserPage } from '@/lib/guards';
import { noticeParams } from '@/lib/errors';
import { createClient } from '@/lib/supabase/server';
import { ClientBookings } from './client-bookings';
import type { MyBooking } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Meus agendamentos — Área do cliente' };

interface ProfileLite {
  full_name: string | null;
  email: string | null;
}

export default async function ClientAreaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireUserPage('/cliente');
  // Quem é dono ou profissional usa o próprio painel; a área do cliente é para clientes.
  if (ctx.memberships.some((m) => m.role === 'owner')) redirect('/painel');
  if (ctx.memberships.some((m) => m.role === 'professional')) redirect('/profissional');

  const sp = await searchParams;
  const { error, ok } = noticeParams(sp);
  const supabase = await createClient();
  const [{ data: profileData }, { data: bookingsData }] = await Promise.all([
    supabase.from('profiles').select('full_name,email').eq('id', ctx.user_id!).maybeSingle(),
    supabase.rpc('get_my_bookings'),
  ]);
  const profile = (profileData ?? null) as ProfileLite | null;
  const bookings = (bookingsData ?? []) as MyBooking[];
  const displayName = (profile?.full_name ?? '').trim().split(/\s+/)[0] || 'cliente';

  return (
    <div className="flex min-h-screen flex-col bg-sand">
      <header className="border-b border-ink/6 bg-sand/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-5">
          <Link href="/" aria-label="EstiloFlow — página inicial"><Brand /></Link>
          <div className="flex items-center gap-2">
            <Link href="/meus-agendamentos" className="btn-ghost btn-sm">
              <History size={15} aria-hidden="true" /> Buscar por e-mail
            </Link>
            <LogoutButton className="[&_button]:btn-ghost [&_button]:btn-sm" />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-9 sm:py-12">
        <PageHeader
          eyebrow="Área do cliente"
          title={`Olá, ${displayName}!`}
          subtitle={
            <>
              Aqui ficam os seus agendamentos em todos os estabelecimentos que usam o EstiloFlow. Você está conectado como{' '}
              <strong className="text-ink/75">{ctx.email}</strong>.
            </>
          }
          actions={
            <Link href="/meus-agendamentos" className="btn-secondary">
              <History size={16} aria-hidden="true" /> Histórico sem conta
            </Link>
          }
        />

        <Notice error={error} className="mb-4" />
        <Notice ok={ok} className="mb-4" />

        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-ink/8 bg-white/70 px-4 py-3 text-xs leading-relaxed text-ink/55">
          <UserRound size={16} className="mt-0.5 shrink-0 text-plum" aria-hidden="true" />
          <p>
            Agendamentos feitos com o <strong className="text-ink/75">mesmo e-mail</strong> da sua conta aparecem aqui automaticamente,
            mesmo os que você marcou sem login. Quer marcar um novo? Acesse a página do estabelecimento e escolha o horário.
          </p>
        </div>

        {bookings.length === 0 ? (
          <div className="flex flex-col items-center rounded-3xl border border-dashed border-ink/15 bg-white/60 px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-plum/8 text-plum">
              <CalendarDays size={22} aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-semibold text-ink">Você ainda não tem agendamentos com este e-mail</p>
            <p className="mt-1 max-w-md text-sm text-ink/55">
              Quando você agendar em qualquer estabelecimento com <strong>{ctx.email}</strong>, o horário aparece por aqui para confirmar,
              remarcar ou cancelar.
            </p>
          </div>
        ) : (
          <ClientBookings bookings={bookings} />
        )}
      </main>
    </div>
  );
}
