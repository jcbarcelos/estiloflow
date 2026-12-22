import Link from 'next/link';
import type { Metadata } from 'next';
import {
  Accessibility,
  CalendarCheck2,
  Clock,
  CreditCard,
  Facebook,
  Globe,
  Instagram,
  MapPin,
  MessageCircle,
  Phone,
  Scissors,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { BrandMark } from '@/components/ui';
import { createAnonClient } from '@/lib/supabase/server';
import { tenantThemeStyle } from '@/lib/theme';
import { WEEKDAY_LABEL } from '@/lib/datetime';
import { formatBRL, fullName } from '@/lib/format';
import { formatDuration } from '@/lib/datetime';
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
  if (!est) return { title: 'Estabelecimento indisponível' };
  return {
    title: `${est.name} — agende seu horário online`,
    description: est.description || `Conheça os serviços, profissionais e horários de ${est.name} e agende online.`,
  };
}

function waLink(phone: string | null | undefined, text: string): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  const withCountry = digits.startsWith('55') ? digits : `55${digits}`;
  return `https://wa.me/${withCountry}?text=${encodeURIComponent(text)}`;
}

export default async function PublicEstablishmentPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const est = await loadEstablishment(slug);

  if (!est) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-sand px-5 text-center">
        <BrandMark size={56} />
        <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight text-ink">Página indisponível</h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-ink/60">
          Este estabelecimento não foi encontrado, ainda não publicou a página ou está com o agendamento online temporariamente
          suspenso. Se você já tem um horário marcado, use o link enviado por e-mail.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href="/meus-agendamentos" className="btn-secondary">Meus agendamentos</Link>
          <Link href="/" className="btn-ghost">Conhecer o EstiloFlow</Link>
        </div>
      </div>
    );
  }

  const style = tenantThemeStyle(est);
  const address = est.address ?? ({} as PublicEstablishment['address']);
  const addressLine = [
    [address.street, address.number].filter(Boolean).join(', '),
    address.complement,
    address.neighborhood,
    [address.city, address.state].filter(Boolean).join(' - '),
  ]
    .filter(Boolean)
    .join(' · ');
  const mapsQuery = [addressLine, address.zip].filter(Boolean).join(', ');
  const mapsUrl =
    est.map_url ||
    (mapsQuery ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}` : null);
  const wa = waLink(est.whatsapp ?? est.phone, `Olá! Vi a página de ${est.name} e gostaria de agendar um horário.`);
  const instagramUrl = est.instagram
    ? est.instagram.startsWith('http')
      ? est.instagram
      : `https://instagram.com/${est.instagram.replace(/^@/, '')}`
    : null;
  const facebookUrl = est.facebook
    ? est.facebook.startsWith('http')
      ? est.facebook
      : `https://facebook.com/${est.facebook}`
    : null;
  const websiteUrl = est.website ? (est.website.startsWith('http') ? est.website : `https://${est.website}`) : null;

  // Agrupa os períodos de funcionamento por dia da semana (pode haver pausa).
  const hoursByDay = new Map<number, { opens_at: string; closes_at: string }[]>();
  for (const h of est.business_hours ?? []) {
    const list = hoursByDay.get(h.weekday) ?? [];
    list.push({ opens_at: h.opens_at, closes_at: h.closes_at });
    hoursByDay.set(h.weekday, list);
  }
  const anyHours = (est.business_hours ?? []).length > 0;
  const professionals = est.professionals ?? [];
  const services = est.services ?? [];

  return (
    <div className="tenant-scope min-h-screen" style={{ ...style, backgroundColor: 'var(--t-bg)' }}>
      {/* Cabeçalho */}
      <header className="sticky top-0 z-30 border-b border-ink/6 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            {est.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={est.logo_url} alt="" className="h-9 w-9 rounded-xl object-cover" />
            ) : (
              <span className="tenant-primary-bg flex h-9 w-9 items-center justify-center rounded-xl text-sm font-extrabold">
                {est.name.slice(0, 1).toUpperCase()}
              </span>
            )}
            <span className="truncate text-sm font-extrabold text-ink">{est.name}</span>
          </div>
          <Link href={`/e/${est.slug}/agendar`} className="tenant-btn px-4 py-2 text-[13px]">
            <CalendarCheck2 size={15} aria-hidden="true" /> Agendar
          </Link>
        </div>
      </header>

      {/* Capa + apresentação */}
      <section className="relative">
        <div
          className="h-48 w-full bg-cover bg-center sm:h-72"
          style={{
            backgroundImage: est.cover_url
              ? `linear-gradient(180deg, rgba(0,0,0,0.05), rgba(0,0,0,0.35)), url(${est.cover_url})`
              : `linear-gradient(135deg, var(--t-primary), var(--t-secondary))`,
          }}
        />
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="-mt-14 rounded-3xl border border-ink/8 bg-white p-5 shadow-lift sm:-mt-16 sm:p-7">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-4">
                {est.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={est.logo_url}
                    alt={`Logotipo de ${est.name}`}
                    className="h-16 w-16 shrink-0 rounded-2xl object-cover ring-4 ring-white sm:h-20 sm:w-20"
                  />
                ) : (
                  <span className="tenant-primary-bg flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl font-display text-2xl font-semibold sm:h-20 sm:w-20">
                    {est.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div>
                  <h1 className="font-display text-2xl font-semibold leading-tight tracking-tight text-ink sm:text-3xl">{est.name}</h1>
                  <p className="mt-1.5 flex items-center gap-1.5 text-sm text-ink/55">
                    <MapPin size={14} aria-hidden="true" />
                    {[address.neighborhood, address.city].filter(Boolean).join(', ') || 'Atendimento com hora marcada'}
                  </p>
                  {est.description && (
                    <p className="mt-3 max-w-2xl whitespace-pre-line text-[14.5px] leading-relaxed text-ink/65">{est.description}</p>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col">
                <Link href={`/e/${est.slug}/agendar`} className="tenant-btn justify-center px-5 py-2.5">
                  <CalendarCheck2 size={16} aria-hidden="true" /> Agendar horário
                </Link>
                {wa && (
                  <a href={wa} target="_blank" rel="noreferrer" className="tenant-btn-outline justify-center px-5 py-2.5">
                    <MessageCircle size={16} aria-hidden="true" /> WhatsApp
                  </a>
                )}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-ink/6 pt-4 text-[13px] text-ink/60">
              {est.phone && (
                <a href={`tel:+55${est.phone.replace(/\D/g, '')}`} className="inline-flex items-center gap-1.5 hover:text-ink">
                  <Phone size={14} aria-hidden="true" /> {est.phone}
                </a>
              )}
              {est.email && <span className="inline-flex items-center gap-1.5">{est.email}</span>}
              {instagramUrl && (
                <a href={instagramUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-ink">
                  <Instagram size={14} aria-hidden="true" /> Instagram
                </a>
              )}
              {facebookUrl && (
                <a href={facebookUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-ink">
                  <Facebook size={14} aria-hidden="true" /> Facebook
                </a>
              )}
              {websiteUrl && (
                <a href={websiteUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-ink">
                  <Globe size={14} aria-hidden="true" /> Site
                </a>
              )}
              {timeLabel(est.timezone) && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock size={14} aria-hidden="true" /> {timeLabel(est.timezone)}
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-5xl space-y-10 px-4 py-10 sm:px-6">
        {/* Serviços */}
        <section id="servicos">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <p className="eyebrow" style={{ color: 'var(--t-primary)' }}>Serviços</p>
              <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">Escolha o seu cuidado</h2>
            </div>
            {services.length > 0 && (
              <Link href={`/e/${est.slug}/agendar`} className="hidden text-sm font-bold sm:inline" style={{ color: 'var(--t-primary)' }}>
                Agendar agora →
              </Link>
            )}
          </div>
          {services.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-ink/15 bg-white/60 px-5 py-6 text-sm text-ink/55">
              Os serviços estão sendo atualizados. Entre em contato para mais informações.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {services.map((s) => (
                <article key={s.id} className="flex flex-col rounded-2xl border border-ink/8 bg-white p-5 shadow-soft">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-[15px] font-extrabold text-ink">{s.name}</h3>
                    <span className="shrink-0 font-display text-lg font-semibold" style={{ color: 'var(--t-primary)' }}>
                      {formatBRL(s.price_cents)}
                    </span>
                  </div>
                  {s.description && <p className="mt-1.5 flex-1 text-[13px] leading-relaxed text-ink/55">{s.description}</p>}
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink/45">
                      <Clock size={13} aria-hidden="true" /> {formatDuration(s.duration_minutes)}
                    </span>
                    <Link
                      href={`/e/${est.slug}/agendar?servico=${s.id}`}
                      className="tenant-btn-outline px-3.5 py-1.5 text-xs"
                    >
                      Agendar
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Profissionais */}
        {professionals.length > 0 && (
          <section id="equipe">
            <p className="eyebrow" style={{ color: 'var(--t-primary)' }}>Equipe</p>
            <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">Quem cuida de você</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {professionals.map((p) => {
                const svcNames = p.service_ids
                  .map((id) => services.find((s) => s.id === id)?.name)
                  .filter(Boolean) as string[];
                return (
                  <article key={p.id} className="rounded-2xl border border-ink/8 bg-white p-5 shadow-soft">
                    <div className="flex items-center gap-3">
                      {p.photo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.photo_url} alt="" className="h-14 w-14 rounded-full object-cover ring-2 ring-mist" />
                      ) : (
                        <span
                          className="flex h-14 w-14 items-center justify-center rounded-full text-lg font-extrabold text-white"
                          style={{ backgroundColor: p.color || 'var(--t-primary)' }}
                        >
                          <UserRound size={22} aria-hidden="true" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <h3 className="truncate text-[15px] font-extrabold text-ink">{fullName(p.first_name, p.last_name)}</h3>
                        {svcNames.length > 0 && (
                          <p className="mt-0.5 line-clamp-2 text-xs text-ink/50">Especialista em {svcNames.slice(0, 3).join(', ')}</p>
                        )}
                      </div>
                    </div>
                    {p.bio && <p className="mt-3 text-[13px] leading-relaxed text-ink/60">{p.bio}</p>}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Horários, localização e pagamento */}
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-ink/8 bg-white p-5 shadow-soft">
            <div className="flex items-center gap-2">
              <Clock size={17} aria-hidden="true" style={{ color: 'var(--t-primary)' }} />
              <h2 className="text-[15px] font-bold text-ink">Horários de funcionamento</h2>
            </div>
            {!anyHours ? (
              <p className="mt-3 text-sm text-ink/50">Horários informados pelo atendimento.</p>
            ) : (
              <ul className="mt-3 divide-y divide-ink/6 text-sm">
                {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                  const list = hoursByDay.get(d) ?? [];
                  return (
                    <li key={d} className="flex items-center justify-between gap-3 py-2">
                      <span className={list.length ? 'font-semibold text-ink' : 'text-ink/40'}>{WEEKDAY_LABEL[d]}</span>
                      {list.length === 0 ? (
                        <span className="text-xs font-semibold text-ink/40">Fechado</span>
                      ) : (
                        <span className="text-right text-[13px] font-semibold tabular-nums text-ink/70">
                          {list.map((h) => `${h.opens_at.slice(0, 5)}–${h.closes_at.slice(0, 5)}`).join(' · ')}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {(est.upcoming_holidays ?? []).length > 0 && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900">
                <strong className="flex items-center gap-1.5"><Sparkles size={12} aria-hidden="true" /> Próximos feriados / folgas</strong>
                <ul className="mt-1.5 space-y-1">
                  {est.upcoming_holidays.slice(0, 5).map((h) => (
                    <li key={h.date}>
                      {new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: '2-digit', month: '2-digit' }).format(new Date(`${h.date}T12:00:00Z`))}
                      {h.name ? ` — ${h.name}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-ink/8 bg-white p-5 shadow-soft">
              <div className="flex items-center gap-2">
                <MapPin size={17} aria-hidden="true" style={{ color: 'var(--t-primary)' }} />
                <h2 className="text-[15px] font-bold text-ink">Como chegar</h2>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink/65">
                {addressLine || 'Endereço disponível pelos canais de contato.'}
                {address.zip ? ` · CEP ${address.zip}` : ''}
              </p>
              {mapsUrl && (
                <a href={mapsUrl} target="_blank" rel="noreferrer" className="tenant-btn-outline mt-3 px-4 py-2 text-xs">
                  <MapPin size={14} aria-hidden="true" /> Abrir no mapa
                </a>
              )}
            </div>

            {(est.payment_methods ?? []).length > 0 && (
              <div className="rounded-2xl border border-ink/8 bg-white p-5 shadow-soft">
                <div className="flex items-center gap-2">
                  <CreditCard size={17} aria-hidden="true" style={{ color: 'var(--t-primary)' }} />
                  <h2 className="text-[15px] font-bold text-ink">Formas de pagamento</h2>
                </div>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {est.payment_methods.map((pm) => (
                    <li key={pm.id} className="rounded-full bg-mist px-3 py-1.5 text-xs font-bold text-ink/70">{pm.name}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>

        {/* Regras */}
        <section className="rounded-2xl border border-ink/8 bg-white/70 p-5 text-[13px] leading-relaxed text-ink/60">
          <h2 className="flex items-center gap-2 text-[15px] font-bold text-ink">
            <Accessibility size={17} aria-hidden="true" style={{ color: 'var(--t-primary)' }} /> Antes de agendar
          </h2>
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            <li>• Agendamento online com confirmação por e-mail e link pessoal para confirmar, remarcar ou cancelar.</li>
            <li>• Remarcações e cancelamentos pelo link até {formatWindow(est.booking_rules.cancel_window_minutes)} antes do horário.</li>
            <li>• Você pode agendar sem criar conta — seu histórico fica salvo pelo e-mail ou telefone informado.</li>
            <li>• Os horários respeitam a duração de cada serviço e a agenda de cada profissional.</li>
          </ul>
        </section>

        {/* CTA final */}
        <section
          className="rounded-3xl px-6 py-9 text-center sm:px-10"
          style={{ background: `linear-gradient(135deg, var(--t-primary), color-mix(in srgb, var(--t-primary) 70%, black))`, color: 'var(--t-on-primary)' }}
        >
          <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">Pronto para cuidar de você?</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm opacity-85">
            Escolha o serviço, o profissional e o melhor horário. Leva menos de um minuto.
          </p>
          <Link href={`/e/${est.slug}/agendar`} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-extrabold text-ink shadow-soft transition hover:-translate-y-0.5">
            <Scissors size={16} aria-hidden="true" /> Agendar meu horário
          </Link>
        </section>
      </main>

      <footer className="border-t border-ink/6 bg-white/60">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-ink/45 sm:flex-row sm:px-6">
          <span>© {new Date().getFullYear()} {est.name}</span>
          <Link href="/meus-agendamentos" className="font-semibold text-ink/55 hover:text-ink">Já agendei — ver meus agendamentos</Link>
          <Link href="/" className="inline-flex items-center gap-1.5 font-semibold text-ink/45 hover:text-ink">
            <BrandMark size={18} /> Feito com EstiloFlow
          </Link>
        </div>
      </footer>
    </div>
  );
}

function timeLabel(timeZone: string): string | null {
  if (!timeZone) return null;
  const city = timeZone.split('/').pop()?.replace(/_/g, ' ');
  return city ? `Horário de ${city}` : null;
}

function formatWindow(minutes: number): string {
  if (minutes <= 0) return 'qualquer momento';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}
