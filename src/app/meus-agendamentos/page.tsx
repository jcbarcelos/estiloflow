import Link from 'next/link';
import type { Metadata } from 'next';
import { CalendarClock, History, Ticket } from 'lucide-react';
import { Brand, BrandMark } from '@/components/ui';
import { readBookingTokens } from '@/lib/booking-cookie';
import { HistoryLookup } from '@/components/public/HistoryLookup';
import { createAnonClient } from '@/lib/supabase/server';
import { formatDateTime } from '@/lib/datetime';
import { formatBRL } from '@/lib/format';
import type { BookingView } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Meus agendamentos' };

interface SavedBooking {
  token: string;
  booking: BookingView;
}

async function loadBookings(): Promise<SavedBooking[]> {
  const tokens = await readBookingTokens();
  if (tokens.length === 0) return [];
  const anon = createAnonClient();
  const rows = await Promise.all(
    tokens.map(async (token) => {
      const { data } = await anon.rpc('get_booking_by_token', { p_token: token });
      return data ? { token, booking: data as BookingView } : null;
    }),
  );
  const list = rows.filter((r): r is SavedBooking => Boolean(r));
  list.sort((a, b) => new Date(b.booking.starts_at).getTime() - new Date(a.booking.starts_at).getTime());
  return list;
}

function statusLabel(status: string): string {
  return status === 'scheduled' ? 'Agendado' : status === 'completed' ? 'Concluído' : status === 'canceled' ? 'Cancelado' : 'Não compareceu';
}

export default async function MyBookingsPage() {
  const saved = await loadBookings();
  const upcoming = saved.filter((s) => s.booking.status === 'scheduled' && new Date(s.booking.starts_at).getTime() > Date.now());
  const others = saved.filter((s) => !upcoming.includes(s));

  return (
    <div className="flex min-h-screen flex-col bg-sand">
      <header className="border-b border-ink/6 bg-sand/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-5">
          <Link href="/" aria-label="EstiloFlow — página inicial"><Brand /></Link>
          <div className="flex items-center gap-2">
            <Link href="/cliente/entrar" className="btn-ghost text-xs">Área do cliente</Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-9 sm:py-12">
        <div className="eyebrow">Seus horários</div>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-ink">Meus agendamentos</h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink/60">
          Veja os agendamentos feitos neste navegador ou recupere todo o seu histórico confirmando o seu e-mail. Não é preciso
          criar conta: o histórico fica salvo pelo e-mail ou telefone informado na hora de agendar.
        </p>

        {upcoming.length > 0 && (
          <section className="mt-8">
            <h2 className="flex items-center gap-2 text-[15px] font-bold text-ink">
              <CalendarClock size={17} className="text-plum" aria-hidden="true" /> Próximos horários ({upcoming.length})
            </h2>
            <ul className="mt-3 space-y-3">
              {upcoming.map(({ token, booking }) => (
                <li key={token}>
                  <Link
                    href={`/agendamento/${token}`}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-ink/8 bg-white p-4 shadow-soft transition hover:border-plum/30 hover:shadow-lift"
                    data-testid={`saved-booking-${booking.id}`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {booking.establishment.logo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={booking.establishment.logo_url} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" />
                      ) : (
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-plum/10 text-plum"><Ticket size={18} aria-hidden="true" /></span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-ink">{booking.service_name} · {booking.establishment.name}</p>
                        <p className="mt-0.5 text-xs text-ink/55">
                          {formatDateTime(booking.starts_at, booking.establishment.timezone)} · {booking.professional_name}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-bold text-ink/50">
                          <span className="rounded-full bg-plum/8 px-2 py-0.5 text-plum">{statusLabel(booking.status)}</span>
                          {booking.client_confirmed_at ? (
                            <span className="rounded-full bg-sage/12 px-2 py-0.5 text-sage">Presença confirmada</span>
                          ) : (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">Confirme sua presença</span>
                          )}
                          <span>{booking.covered_by_club ? 'Incluído no clube' : formatBRL(booking.price_cents)}</span>
                        </div>
                      </div>
                    </div>
                    <span className="btn-secondary btn-sm">Gerenciar</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {others.length > 0 && (
          <section className="mt-8">
            <h2 className="text-[15px] font-bold text-ink">Outros agendamentos ({others.length})</h2>
            <ul className="mt-3 space-y-2">
              {others.map(({ token, booking }) => (
                <li key={token}>
                  <Link
                    href={`/agendamento/${token}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/8 bg-white/70 px-4 py-3 text-sm transition hover:border-plum/25 hover:bg-white"
                  >
                    <span className="min-w-0">
                      <strong className="text-ink">{booking.service_name}</strong>
                      <span className="text-ink/55"> · {booking.establishment.name} · {formatDateTime(booking.starts_at, booking.establishment.timezone)}</span>
                    </span>
                    <span className="text-xs font-bold text-ink/45">{statusLabel(booking.status)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-10 card p-6 sm:p-7" data-testid="history-section">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-plum/10 text-plum"><History size={19} aria-hidden="true" /></span>
            <div>
              <h2 className="font-display text-xl font-semibold text-ink">Recuperar histórico por e-mail</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-ink/55">
                Agendou em outro celular ou apagou o e-mail de confirmação? Confirme seu e-mail para ver todos os agendamentos e
                receber um novo link de gestão para os próximos horários.
              </p>
            </div>
          </div>
          <div className="mt-5">
            <HistoryLookup />
          </div>
        </section>

        <div className="mt-8 flex items-start gap-3 rounded-2xl border border-ink/8 bg-white/60 p-4 text-xs leading-relaxed text-ink/55">
          <BrandMark size={30} />
          <p>
            Quer mais praticidade? <Link href="/cliente/cadastro" className="link">Crie uma conta de cliente</Link> pelo
            EstiloFlow e acompanhe seus horários em qualquer dispositivo. Já tem conta?{' '}
            <Link href="/cliente/entrar" className="link">Entrar</Link>.
          </p>
        </div>
      </main>
    </div>
  );
}
