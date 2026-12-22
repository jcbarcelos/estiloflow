import Link from 'next/link';
import type { Metadata } from 'next';
import { CalendarDays, Clock, Crown, MapPin, MessageCircle, Phone, Scissors, UserRound } from 'lucide-react';
import { Badge, BrandMark } from '@/components/ui';
import { StatusBadge } from '@/components/AppointmentBits';
import { BookingManage } from '@/components/public/BookingManage';
import { createAnonClient } from '@/lib/supabase/server';
import { tenantThemeStyle } from '@/lib/theme';
import { formatDateTimeFull, formatDuration } from '@/lib/datetime';
import { formatBRL } from '@/lib/format';
import type { BookingView } from '@/lib/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Meu agendamento' };

async function loadBooking(token: string): Promise<BookingView | null> {
  if (!/^[a-f0-9]{48}$/i.test(token)) return null;
  try {
    const anon = createAnonClient();
    const { data } = await anon.rpc('get_booking_by_token', { p_token: token });
    return (data as BookingView | null) ?? null;
  } catch {
    return null;
  }
}

export default async function ManageBookingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const booking = await loadBooking(token);

  if (!booking) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-sand px-5 text-center">
        <BrandMark size={56} />
        <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight text-ink">Agendamento não encontrado</h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-ink/60">
          O link pode estar incompleto ou ter sido substituído por um novo link enviado por e-mail. Confira a mensagem de
          confirmação mais recente ou consulte seus agendamentos pelo e-mail.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href="/meus-agendamentos" className="btn-primary">Consultar por e-mail</Link>
          <Link href="/" className="btn-ghost">Início</Link>
        </div>
      </div>
    );
  }

  const est = booking.establishment;
  const tz = est.timezone;
  const addressLine = [
    [est.address_street, est.address_number].filter(Boolean).join(', '),
    est.address_neighborhood,
    [est.address_city, est.address_state].filter(Boolean).join(' - '),
  ]
    .filter(Boolean)
    .join(' · ');
  const mapsUrl = addressLine ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressLine)}` : null;
  const waDigits = (est.whatsapp ?? est.phone ?? '').replace(/\D/g, '');
  const waUrl = waDigits.length >= 10 ? `https://wa.me/${waDigits.startsWith('55') ? waDigits : `55${waDigits}`}` : null;

  return (
    <div className="tenant-scope min-h-screen" style={{ ...tenantThemeStyle(est), backgroundColor: 'var(--t-bg)' }} data-testid="manage-booking-page">
      <header className="border-b border-ink/6 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href={`/e/${est.slug}`} className="flex min-w-0 items-center gap-2.5">
            {est.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={est.logo_url} alt="" className="h-9 w-9 rounded-xl object-cover" />
            ) : (
              <BrandMark size={36} />
            )}
            <span className="truncate text-sm font-extrabold text-ink">{est.name}</span>
          </Link>
          <Link href="/meus-agendamentos" className="text-xs font-bold text-ink/55 hover:text-ink">Meus agendamentos</Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-7 sm:px-6 sm:py-10">
        <div className="mb-5">
          <p className="eyebrow" style={{ color: 'var(--t-primary)' }}>Seu agendamento</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink">Olá, {booking.client_name.split(' ')[0]}!</h1>
          <p className="mt-1.5 text-sm text-ink/55">Gerencie seu horário abaixo. O link desta página é pessoal — guarde-o com carinho.</p>
        </div>

        <section className="mb-4 overflow-hidden rounded-3xl border border-ink/8 bg-white shadow-soft">
          <div className="p-5 sm:p-7" style={{ background: `linear-gradient(135deg, var(--t-primary), color-mix(in srgb, var(--t-primary) 72%, black))`, color: 'var(--t-on-primary)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] opacity-75">Data e hora</span>
              <span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider">
                {booking.status === 'scheduled' ? 'Agendado' : booking.status === 'completed' ? 'Concluído' : booking.status === 'canceled' ? 'Cancelado' : 'Não compareceu'}
              </span>
            </div>
            <p className="mt-2 font-display text-3xl font-semibold capitalize leading-tight sm:text-4xl">
              {new Intl.DateTimeFormat('pt-BR', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(booking.starts_at))}
            </p>
            <p className="mt-1 text-lg font-extrabold tabular-nums opacity-95">
              às {new Intl.DateTimeFormat('pt-BR', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(booking.starts_at))}
            </p>
          </div>
          <dl className="grid gap-4 p-5 sm:grid-cols-2 sm:p-7">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--t-primary-soft)]" style={{ color: 'var(--t-primary)' }}>
                <Scissors size={18} aria-hidden="true" />
              </span>
              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-ink/40">Serviço</dt>
                <dd className="mt-0.5 text-sm font-extrabold text-ink">{booking.service_name}</dd>
                <dd className="mt-0.5 flex items-center gap-1.5 text-xs text-ink/50">
                  <Clock size={12} aria-hidden="true" /> {formatDuration(booking.duration_minutes)}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--t-primary-soft)]" style={{ color: 'var(--t-primary)' }}>
                <UserRound size={18} aria-hidden="true" />
              </span>
              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-ink/40">Profissional</dt>
                <dd className="mt-0.5 text-sm font-extrabold text-ink">{booking.professional_name}</dd>
                {booking.covered_by_club && (
                  <dd className="mt-1"><Badge tone="gold"><Crown size={11} aria-hidden="true" /> Incluído no clube</Badge></dd>
                )}
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--t-primary-soft)]" style={{ color: 'var(--t-primary)' }}>
                <CalendarDays size={18} aria-hidden="true" />
              </span>
              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-ink/40">Valor</dt>
                <dd className="mt-0.5 text-sm font-extrabold text-ink">
                  {booking.covered_by_club ? 'Incluído no clube' : formatBRL(booking.price_cents)}
                </dd>
                <dd className="mt-0.5 text-xs text-ink/50">Pagamento realizado no estabelecimento</dd>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--t-primary-soft)]" style={{ color: 'var(--t-primary)' }}>
                <MapPin size={18} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <dt className="text-xs font-bold uppercase tracking-wider text-ink/40">Endereço</dt>
                <dd className="mt-0.5 text-sm font-semibold text-ink/75">{addressLine || 'Consulte o estabelecimento'}</dd>
                {mapsUrl && (
                  <dd className="mt-1">
                    <a href={mapsUrl} target="_blank" rel="noreferrer" className="text-xs font-bold" style={{ color: 'var(--t-primary)' }}>Abrir no mapa →</a>
                  </dd>
                )}
              </div>
            </div>
            {booking.notes && (
              <div className="rounded-xl bg-mist px-4 py-3 text-xs leading-relaxed text-ink/60 sm:col-span-2">
                <strong className="text-ink/75">Observações:</strong> {booking.notes}
              </div>
            )}
          </dl>
        </section>

        <BookingManage booking={booking} token={token} />

        <section className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/8 bg-white/70 px-4 py-3.5 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            {est.phone && (
              <a href={`tel:+55${est.phone.replace(/\D/g, '')}`} className="tenant-btn-outline px-3.5 py-2 text-xs">
                <Phone size={14} aria-hidden="true" /> {est.phone}
              </a>
            )}
            {waUrl && (
              <a href={waUrl} target="_blank" rel="noreferrer" className="tenant-btn-outline px-3.5 py-2 text-xs">
                <MessageCircle size={14} aria-hidden="true" /> WhatsApp
              </a>
            )}
          </div>
          <Link href={`/e/${est.slug}`} className="text-xs font-bold" style={{ color: 'var(--t-primary)' }}>
            Ver página do estabelecimento →
          </Link>
        </section>

        <p className="mt-6 text-center text-xs text-ink/40">
          Agendamento feito em {formatDateTimeFull(booking.created_at, tz)} · ref. {booking.id.slice(0, 8).toUpperCase()}
        </p>
      </main>
    </div>
  );
}
