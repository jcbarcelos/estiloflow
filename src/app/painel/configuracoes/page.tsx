import Link from 'next/link';
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  MapPin,
  Palette,
  Plus,
  Save,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { SubmitButton } from '@/components/SubmitButton';
import { Notice, PageHeader, SectionCard, cn } from '@/components/ui';
import { DEFAULT_THEME, THEME_PRESETS, readableTextOn } from '@/lib/colors';
import { noticeParams } from '@/lib/errors';
import { requireOwnerPage } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { maskPhoneInput } from '@/lib/format';
import { slugify } from '@/lib/validation';
import {
  addPaymentMethodAction,
  removePaymentMethodAction,
  togglePaymentMethodAction,
  togglePublishedAction,
  updateColorsAction,
  updateEstablishmentAction,
  uploadCoverAction,
  uploadLogoAction,
} from './actions';

export const metadata = { title: 'Configurações' };

type TabKey = 'marca' | 'dados' | 'publicacao';

const TABS: { key: TabKey; label: string; icon: typeof Palette }[] = [
  { key: 'marca', label: 'Identidade visual', icon: Palette },
  { key: 'dados', label: 'Dados e contato', icon: MapPin },
  { key: 'publicacao', label: 'Publicação', icon: Globe },
];

interface EstRow {
  id: string;
  name: string;
  slug: string;
  description: string;
  logo_url: string | null;
  cover_url: string | null;
  primary_color: string;
  secondary_color: string;
  background_color: string;
  email: string;
  phone: string;
  whatsapp: string | null;
  instagram: string | null;
  facebook: string | null;
  website: string | null;
  address_street: string | null;
  address_number: string | null;
  address_complement: string | null;
  address_neighborhood: string | null;
  address_city: string | null;
  address_state: string | null;
  address_zip: string | null;
  map_url: string | null;
  is_published: boolean;
  timezone: string;
}

export default async function ConfiguracoesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { estId } = await requireOwnerPage();
  const sp = await searchParams;
  const { error, ok } = noticeParams(sp);
  const tab: TabKey = sp.aba === 'dados' || sp.aba === 'publicacao' ? sp.aba : 'marca';
  const supabase = await createClient();

  const [{ data: estData }, { data: methodsData }, counts] = await Promise.all([
    supabase.from('establishments').select('*').eq('id', estId).single(),
    supabase
      .from('payment_methods')
      .select('id,name,active,sort_order')
      .eq('establishment_id', estId)
      .order('sort_order')
      .order('name'),
    Promise.all([
      supabase.from('business_hours').select('id', { count: 'exact', head: true }).eq('establishment_id', estId),
      supabase.from('services').select('id', { count: 'exact', head: true }).eq('establishment_id', estId).eq('active', true),
      supabase.from('professionals').select('id', { count: 'exact', head: true }).eq('establishment_id', estId).eq('active', true),
    ]),
  ]);

  const est = estData as EstRow | null;
  if (!est) return null;
  const methods = (methodsData ?? []) as Array<{ id: string; name: string; active: boolean; sort_order: number }>;
  const [hoursCount, svcCount, profCount] = counts.map((c) => c.count ?? 0);

  const presets = [...THEME_PRESETS, DEFAULT_THEME];
  const activePreset = presets.findIndex(
    (p) => p.primary.toUpperCase() === est.primary_color.toUpperCase() && p.secondary.toUpperCase() === est.secondary_color.toUpperCase() && p.background.toUpperCase() === est.background_color.toUpperCase(),
  );
  const currentBg = /^#[0-9A-Fa-f]{6}$/.test(est.background_color) ? est.background_color : DEFAULT_THEME.background;
  const currentPrimary = /^#[0-9A-Fa-f]{6}$/.test(est.primary_color) ? est.primary_color : DEFAULT_THEME.primary;

  const readiness = [
    { ok: hoursCount > 0, label: 'Horários de funcionamento', href: '/painel/horarios' },
    { ok: svcCount > 0, label: 'Serviço ativo cadastrado', href: '/painel/servicos' },
    { ok: profCount > 0, label: 'Profissional ativo cadastrado', href: '/painel/equipe' },
    { ok: methods.some((m) => m.active), label: 'Forma de pagamento ativa', href: `?aba=dados` },
  ];
  const ready = readiness.every((r) => r.ok);

  return (
    <div data-testid="configuracoes-page">
      <PageHeader
        eyebrow="Configurações"
        title="Personalização e publicação"
        subtitle="Monte a identidade visual do seu negócio, mantenha contatos e endereço atualizados e publique sua página de agendamento. As alterações de marca valem para o painel e para a página pública."
        actions={
          est.is_published ? (
            <a href={`/e/${est.slug}`} target="_blank" rel="noreferrer" className="btn-secondary">
              Ver página pública <ExternalLink size={14} aria-hidden="true" />
            </a>
          ) : undefined
        }
      />

      <Notice error={error} ok={ok} className="mb-5" />

      <nav className="mb-6 flex gap-1.5 overflow-x-auto rounded-2xl border border-ink/8 bg-white/70 p-1.5" aria-label="Seções das configurações">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/painel/configuracoes?aba=${t.key}`}
            className={cn(
              'inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-bold transition',
              tab === t.key ? 'tenant-primary-bg shadow-soft' : 'text-ink/55 hover:bg-mist hover:text-ink',
            )}
            style={tab === t.key ? { backgroundColor: 'var(--t-primary)', color: 'var(--t-on-primary)' } : undefined}
            data-testid={`config-tab-${t.key}`}
          >
            <t.icon size={15} aria-hidden="true" /> {t.label}
          </Link>
        ))}
      </nav>

      {tab === 'marca' && (
        <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
          <SectionCard title="Logotipo" description="Use uma imagem quadrada (PNG, JPEG, WebP ou AVIF, até 4 MB). Sem logotipo, mostramos a marca EstiloFlow.">
            <div className="flex flex-wrap items-center gap-4">
              <div
                className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-ink/10 bg-mist"
                data-testid="logo-preview"
              >
                {est.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={est.logo_url} alt="Logotipo atual" className="h-full w-full object-cover" />
                ) : (
                  <ImageIcon size={28} className="text-ink/25" aria-hidden="true" />
                )}
              </div>
              <form action={uploadLogoAction} className="min-w-[220px] flex-1 space-y-2.5" data-testid="logo-form">
                <label htmlFor="logo-file" className="label">Enviar novo logotipo</label>
                <input
                  id="logo-file"
                  name="logo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/avif"
                  required
                  className="block w-full text-xs text-ink/60 file:mr-3 file:rounded-lg file:border-0 file:bg-plum/10 file:px-3 file:py-2 file:text-xs file:font-bold file:text-plum hover:file:bg-plum/15"
                />
                <SubmitButton pendingLabel="Enviando…" size="sm" data-testid="logo-submit">
                  <Upload size={14} aria-hidden="true" /> Enviar logotipo
                </SubmitButton>
              </form>
            </div>
          </SectionCard>

          <SectionCard title="Imagem de capa" description="Aparece no topo da sua página pública. Recomendamos uma imagem horizontal (ex.: 1600 × 600 px).">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex h-24 w-40 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-ink/10 bg-mist">
                {est.cover_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={est.cover_url} alt="Capa atual" className="h-full w-full object-cover" />
                ) : (
                  <ImageIcon size={28} className="text-ink/25" aria-hidden="true" />
                )}
              </div>
              <form action={uploadCoverAction} className="min-w-[220px] flex-1 space-y-2.5" data-testid="cover-form">
                <label htmlFor="cover-file" className="label">Enviar nova capa</label>
                <input
                  id="cover-file"
                  name="cover"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/avif"
                  required
                  className="block w-full text-xs text-ink/60 file:mr-3 file:rounded-lg file:border-0 file:bg-plum/10 file:px-3 file:py-2 file:text-xs file:font-bold file:text-plum hover:file:bg-plum/15"
                />
                <SubmitButton pendingLabel="Enviando…" size="sm" data-testid="cover-submit">
                  <Upload size={14} aria-hidden="true" /> Enviar capa
                </SubmitButton>
              </form>
            </div>
          </SectionCard>

          <SectionCard
            title="Cores do estabelecimento"
            description="As cores são aplicadas no painel, na área do profissional e na página pública de agendamento."
            className="xl:col-span-2"
          >
            <div
              className="mb-5 rounded-2xl border border-ink/8 p-5"
              style={{ backgroundColor: currentBg }}
              data-testid="color-preview"
            >
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold"
                  style={{ backgroundColor: currentPrimary, color: readableTextOn(currentPrimary) }}
                >
                  Agendar horário
                </span>
                <span
                  className="inline-flex items-center rounded-xl border-2 px-4 py-2 text-sm font-bold"
                  style={{ borderColor: est.secondary_color, color: currentPrimary }}
                >
                  Ver serviços
                </span>
                <span className="text-sm font-bold" style={{ color: currentPrimary }}>
                  {est.name}
                </span>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-ink/55">
                Prévia de como botões e destaques aparecem sobre o fundo do seu estabelecimento.
              </p>
            </div>

            <form action={updateColorsAction} className="space-y-5" data-testid="colors-form">
              <fieldset>
                <legend className="label">Paletas prontas</legend>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {presets.map((p, i) => (
                    <label
                      key={`${p.primary}-${i}`}
                      className={cn(
                        'flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition hover:border-plum/40',
                        activePreset === i ? 'border-plum bg-plum/5' : 'border-ink/10 bg-white',
                      )}
                    >
                      <input type="radio" name="preset" value={i} defaultChecked={activePreset === i} className="sr-only" />
                      <span className="flex shrink-0 -space-x-1">
                        <span className="h-5 w-5 rounded-full border border-white" style={{ backgroundColor: p.primary }} />
                        <span className="h-5 w-5 rounded-full border border-white" style={{ backgroundColor: p.secondary }} />
                        <span className="h-5 w-5 rounded-full border border-ink/10" style={{ backgroundColor: p.background }} />
                      </span>
                      <span className="truncate text-ink/75">{'name' in p ? p.name : 'Padrão EstiloFlow'}</span>
                    </label>
                  ))}
                </div>
                <p className="hint">Ao marcar uma paleta, as cores personalizadas abaixo são ignoradas.</p>
              </fieldset>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="primary-color" className="label">Cor principal</label>
                  <div className="flex items-center gap-2">
                    <input id="primary-color" type="color" defaultValue={est.primary_color} className="h-[42px] w-12 cursor-pointer rounded-xl border border-ink/12 bg-white p-1" aria-label="Prévia da cor principal" />
                    <input name="primary_color" defaultValue={est.primary_color} maxLength={7} pattern="^#[0-9A-Fa-f]{6}$" className="input font-mono uppercase" />
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="secondary-color-text">Cor secundária</label>
                  <div className="flex items-center gap-2">
                    <input id="secondary-color" type="color" defaultValue={est.secondary_color} className="h-[42px] w-12 cursor-pointer rounded-xl border border-ink/12 bg-white p-1" aria-label="Prévia da cor secundária" />
                    <input id="secondary-color-text" name="secondary_color" defaultValue={est.secondary_color} maxLength={7} pattern="^#[0-9A-Fa-f]{6}$" className="input font-mono uppercase" />
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="background-color-text">Cor de fundo</label>
                  <div className="flex items-center gap-2">
                    <input id="background-color" type="color" defaultValue={est.background_color} className="h-[42px] w-12 cursor-pointer rounded-xl border border-ink/12 bg-white p-1" aria-label="Prévia da cor de fundo" />
                    <input id="background-color-text" name="background_color" defaultValue={est.background_color} maxLength={7} pattern="^#[0-9A-Fa-f]{6}$" className="input font-mono uppercase" />
                  </div>
                </div>
              </div>
              <SubmitButton pendingLabel="Salvando…" data-testid="colors-submit">
                <Save size={15} aria-hidden="true" /> Salvar cores
              </SubmitButton>
            </form>
          </SectionCard>
        </div>
      )}

      {tab === 'dados' && (
        <div className="space-y-6">
          <SectionCard
            title="Dados do estabelecimento"
            description="Nome, descrição, endereço e redes sociais aparecem na sua página pública e nos e-mails enviados aos clientes."
          >
            <form action={updateEstablishmentAction} className="space-y-5" data-testid="establishment-form">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="est-name" className="label">Nome do estabelecimento *</label>
                  <input id="est-name" name="name" className="input" defaultValue={est.name} required minLength={2} maxLength={120} />
                </div>
                <div>
                  <label htmlFor="est-slug" className="label">Link público *</label>
                  <div className="flex items-center rounded-xl border border-ink/12 bg-white focus-within:border-plum/50">
                    <span className="pl-3.5 text-xs font-semibold text-ink/40">/e/</span>
                    <input
                      id="est-slug"
                      name="slug"
                      className="w-full rounded-xl bg-transparent px-1.5 py-2.5 text-sm text-ink outline-none"
                      defaultValue={est.slug}
                      required
                      maxLength={60}
                      pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                      title="Use apenas letras minúsculas, números e hífens."
                    />
                  </div>
                  <p className="hint">Letras minúsculas, números e hífens. Ex.: studio-{slugify(est.name) || 'bela'}</p>
                </div>
              </div>

              <div>
                <label htmlFor="est-desc" className="label">Descrição / apresentação</label>
                <textarea
                  id="est-desc"
                  name="description"
                  rows={4}
                  maxLength={1200}
                  className="input resize-none"
                  defaultValue={est.description}
                  placeholder="Conte um pouco sobre o seu espaço, diferenciais e cuidados."
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="est-email" className="label">E-mail de contato *</label>
                  <input id="est-email" name="email" type="email" className="input" defaultValue={est.email} required />
                </div>
                <div>
                  <label htmlFor="est-phone" className="label">Telefone *</label>
                  <input id="est-phone" name="phone" type="tel" inputMode="tel" className="input" defaultValue={maskPhoneInput(est.phone)} required />
                </div>
                <div>
                  <label htmlFor="est-whats" className="label">WhatsApp</label>
                  <input id="est-whats" name="whatsapp" type="tel" inputMode="tel" className="input" defaultValue={maskPhoneInput(est.whatsapp ?? '')} placeholder="(11) 98765-4321" />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="est-instagram" className="label">Instagram</label>
                  <input id="est-instagram" name="instagram" className="input" defaultValue={est.instagram ?? ''} maxLength={120} placeholder="@seu.atelie" />
                </div>
                <div>
                  <label htmlFor="est-facebook" className="label">Facebook</label>
                  <input id="est-facebook" name="facebook" className="input" defaultValue={est.facebook ?? ''} maxLength={120} placeholder="facebook.com/seu.atelie" />
                </div>
                <div>
                  <label htmlFor="est-website" className="label">Site</label>
                  <input id="est-website" name="website" type="url" className="input" defaultValue={est.website ?? ''} placeholder="https://" />
                </div>
              </div>

              <div className="rounded-2xl bg-mist/60 p-4">
                <p className="mb-3 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-ink/50">
                  <MapPin size={13} aria-hidden="true" /> Endereço
                </p>
                <div className="grid gap-3 sm:grid-cols-6">
                  <div className="sm:col-span-4">
                    <label htmlFor="est-street" className="label">Rua / avenida</label>
                    <input id="est-street" name="address_street" className="input" defaultValue={est.address_street ?? ''} maxLength={160} />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="est-number" className="label">Número</label>
                    <input id="est-number" name="address_number" className="input" defaultValue={est.address_number ?? ''} maxLength={20} />
                  </div>
                  <div className="sm:col-span-3">
                    <label htmlFor="est-complement" className="label">Complemento</label>
                    <input id="est-complement" name="address_complement" className="input" defaultValue={est.address_complement ?? ''} maxLength={80} placeholder="Sala, bloco…" />
                  </div>
                  <div className="sm:col-span-3">
                    <label htmlFor="est-neighborhood" className="label">Bairro</label>
                    <input id="est-neighborhood" name="address_neighborhood" className="input" defaultValue={est.address_neighborhood ?? ''} maxLength={80} />
                  </div>
                  <div className="sm:col-span-3">
                    <label htmlFor="est-city" className="label">Cidade</label>
                    <input id="est-city" name="address_city" className="input" defaultValue={est.address_city ?? ''} maxLength={80} />
                  </div>
                  <div className="sm:col-span-1">
                    <label htmlFor="est-state" className="label">UF</label>
                    <input id="est-state" name="address_state" className="input uppercase" defaultValue={est.address_state ?? ''} maxLength={2} placeholder="SP" />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="est-zip" className="label">CEP</label>
                    <input id="est-zip" name="address_zip" className="input" defaultValue={est.address_zip ?? ''} maxLength={9} placeholder="00000-000" />
                  </div>
                  <div className="sm:col-span-6">
                    <label htmlFor="est-map" className="label">Link de localização (Google Maps / Waze)</label>
                    <input id="est-map" name="map_url" type="url" className="input" defaultValue={est.map_url ?? ''} placeholder="https://maps.app.goo.gl/…" />
                    <p className="hint">Usado no botão “Como chegar” da página pública.</p>
                  </div>
                </div>
              </div>

              <SubmitButton pendingLabel="Salvando…" data-testid="establishment-submit">
                <Save size={15} aria-hidden="true" /> Salvar dados
              </SubmitButton>
            </form>
          </SectionCard>

          <SectionCard
            title="Formas de pagamento aceitas"
            description="Aparecem como informação na página pública para orientar os clientes."
          >
            <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
              <div>
                {methods.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-ink/15 bg-mist/50 px-4 py-3 text-sm text-ink/55">
                    Nenhuma forma de pagamento cadastrada ainda.
                  </p>
                ) : (
                  <ul className="space-y-2" data-testid="payment-methods-list">
                    {methods.map((m) => (
                      <li key={m.id} className={cn('flex items-center justify-between gap-2 rounded-xl border border-ink/8 px-3.5 py-2.5 text-sm', !m.active && 'opacity-60')}>
                        <span className="flex items-center gap-2 font-bold text-ink">
                          <CreditCard size={15} className="text-plum" aria-hidden="true" /> {m.name}
                          {!m.active && <span className="badge bg-ink/6 text-ink/55">Inativa</span>}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <form action={togglePaymentMethodAction}>
                            <input type="hidden" name="id" value={m.id} />
                            <input type="hidden" name="active" value={m.active ? '0' : '1'} />
                            <SubmitButton pendingLabel="…" variant="ghost" size="sm" className="px-2">
                              {m.active ? 'Desativar' : 'Ativar'}
                            </SubmitButton>
                          </form>
                          <form action={removePaymentMethodAction}>
                            <input type="hidden" name="id" value={m.id} />
                            <SubmitButton pendingLabel="…" variant="ghost" size="sm" className="px-2 text-red-700" confirm={`Remover "${m.name}"?`}>
                              <Trash2 size={14} aria-hidden="true" />
                            </SubmitButton>
                          </form>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <form action={addPaymentMethodAction} className="space-y-3 rounded-2xl bg-mist/60 p-4" data-testid="payment-method-form">
                <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-ink/50">
                  <Plus size={13} aria-hidden="true" /> Nova forma
                </p>
                <div>
                  <label htmlFor="pm-name" className="label">Nome *</label>
                  <input id="pm-name" name="name" className="input" required minLength={2} maxLength={40} placeholder="Ex.: Pix" />
                </div>
                <SubmitButton pendingLabel="Adicionando…" size="sm" data-testid="payment-method-submit">
                  <Plus size={14} aria-hidden="true" /> Adicionar
                </SubmitButton>
              </form>
            </div>
          </SectionCard>
        </div>
      )}

      {tab === 'publicacao' && (
        <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
          <SectionCard
            title="Página pública de agendamento"
            description="Quando publicada e com a assinatura em dia, qualquer pessoa acessa o link, conhece o espaço e agenda sozinha."
          >
            {est.is_published ? (
              <div className="flex items-start gap-3 rounded-2xl border border-sage/25 bg-sage/8 px-4 py-3.5 text-sm text-ink/70">
                <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-sage" aria-hidden="true" />
                <div>
                  <p className="font-bold text-ink">Sua página está publicada</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed">
                    Compartilhe o link abaixo nas suas redes sociais e no WhatsApp. Se a assinatura for bloqueada por falta de
                    pagamento, a página fica temporariamente indisponível sem perder os dados.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-900">
                <Globe size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-bold">Sua página ainda está em rascunho</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed">
                    Conclua os itens de preparação ao lado e publique para liberar o agendamento online.
                  </p>
                </div>
              </div>
            )}

            <div className="mt-4 rounded-xl bg-mist px-4 py-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink/45">Link público</p>
              <p className="mt-1 break-all font-mono text-[13px] font-bold text-ink" data-testid="public-path">/e/{est.slug}</p>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <form action={togglePublishedAction}>
                <input type="hidden" name="publish" value={est.is_published ? '0' : '1'} />
                <SubmitButton
                  pendingLabel={est.is_published ? 'Despublicando…' : 'Publicando…'}
                  variant={est.is_published ? 'secondary' : 'primary'}
                  disabled={!est.is_published && !ready}
                  data-testid="publish-toggle"
                >
                  <Share2 size={15} aria-hidden="true" /> {est.is_published ? 'Despublicar página' : 'Publicar página'}
                </SubmitButton>
              </form>
              {est.is_published && (
                <a href={`/e/${est.slug}`} target="_blank" rel="noreferrer" className="btn-ghost">
                  Abrir página <ExternalLink size={14} aria-hidden="true" />
                </a>
              )}
            </div>
            {!est.is_published && !ready && (
              <p className="hint">Conclua todos os itens de preparação para habilitar a publicação.</p>
            )}
          </SectionCard>

          <SectionCard title="Checklist de preparação" description="Itens necessários para receber agendamentos online com qualidade.">
            <ul className="space-y-2">
              {readiness.map((r) => (
                <li key={r.label} className="flex items-center justify-between gap-2 rounded-xl border border-ink/8 px-3.5 py-2.5 text-sm">
                  <span className="flex items-center gap-2">
                    <span className={cn('flex h-5 w-5 items-center justify-center rounded-full text-white', r.ok ? 'bg-sage' : 'bg-ink/15')}>
                      {r.ok ? <CheckCircle2 size={13} aria-hidden="true" /> : <span className="text-[11px] font-bold">!</span>}
                    </span>
                    <span className={r.ok ? 'font-semibold text-ink' : 'text-ink/65'}>{r.label}</span>
                  </span>
                  <Link href={r.href} className="link text-xs">{r.ok ? 'Revisar' : 'Resolver'}</Link>
                </li>
              ))}
            </ul>
            <div className="mt-4 rounded-xl bg-mist/60 px-4 py-3 text-xs leading-relaxed text-ink/55">
              Precisa de ajuda para percorrer todos os passos? Use o{' '}
              <Link href="/painel/onboarding" className="link">guia de configuração</Link>.
            </div>
          </SectionCard>
        </div>
      )}
    </div>
  );
}
