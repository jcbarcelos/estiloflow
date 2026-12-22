-- EstiloFlow — módulos Premium (clube, financeiro, estoque, CRM) e e-mails/OTP

-- ─────────────────────────────────────────────────────────────────────────────
-- Clube de assinaturas (planos vendidos pelo estabelecimento ao cliente final)
-- ─────────────────────────────────────────────────────────────────────────────
create table public.club_plans (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  name text not null,
  description text not null default '',
  price_cents integer not null check (price_cents >= 0),
  cycle_months integer not null default 1 check (cycle_months between 1 and 12),
  benefit_type text not null check (benefit_type in ('unlimited', 'credits')),
  credits_per_cycle integer check (credits_per_cycle is null or credits_per_cycle between 1 and 999),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (benefit_type = 'unlimited' or credits_per_cycle is not null)
);
create index club_plans_est_idx on public.club_plans(establishment_id, active);

-- Serviços cobertos pelo plano. Nenhum registro = todos os serviços.
create table public.club_plan_services (
  club_plan_id uuid not null references public.club_plans(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  primary key (club_plan_id, service_id)
);

create table public.client_club_subscriptions (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  club_plan_id uuid not null references public.club_plans(id) on delete restrict,
  client_id uuid not null references public.clients(id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'overdue', 'canceled')),
  started_at date not null default current_date,
  current_period_start date not null,
  current_period_end date not null,
  credits_remaining integer,
  price_cents integer not null check (price_cents >= 0),
  canceled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (current_period_end >= current_period_start)
);
create unique index client_club_active_idx
  on public.client_club_subscriptions(establishment_id, client_id)
  where status in ('active', 'overdue');
create index client_club_est_idx on public.client_club_subscriptions(establishment_id, status);

create table public.club_subscription_payments (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  club_subscription_id uuid not null references public.client_club_subscriptions(id) on delete cascade,
  amount_cents integer not null check (amount_cents >= 0),
  paid_at timestamptz not null default now(),
  period_start date not null,
  period_end date not null,
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.appointments
  add column covered_by_club boolean not null default false,
  add column club_subscription_id uuid references public.client_club_subscriptions(id) on delete set null;

-- ─────────────────────────────────────────────────────────────────────────────
-- Financeiro
-- ─────────────────────────────────────────────────────────────────────────────
create table public.finance_categories (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('income', 'expense')),
  created_at timestamptz not null default now(),
  unique (establishment_id, kind, name)
);

create table public.finance_entries (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  type text not null check (type in ('income', 'expense')),
  category_id uuid references public.finance_categories(id) on delete set null,
  description text not null,
  amount_cents integer not null check (amount_cents > 0),
  occurred_on date not null default current_date,
  payment_method text,
  appointment_id uuid references public.appointments(id) on delete set null,
  club_subscription_id uuid references public.client_club_subscriptions(id) on delete set null,
  origin text not null default 'manual' check (origin in ('service', 'club', 'manual')),
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index finance_entries_est_idx on public.finance_entries(establishment_id, occurred_on desc);
create unique index finance_entries_service_once_idx
  on public.finance_entries(appointment_id)
  where origin = 'service' and appointment_id is not null;

-- ─────────────────────────────────────────────────────────────────────────────
-- Estoque
-- ─────────────────────────────────────────────────────────────────────────────
create table public.inventory_products (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  name text not null,
  category text not null default 'Geral',
  sku text,
  unit text not null default 'un',
  cost_cents integer not null default 0 check (cost_cents >= 0),
  sale_price_cents integer check (sale_price_cents is null or sale_price_cents >= 0),
  stock_quantity numeric(12, 3) not null default 0,
  min_stock numeric(12, 3) not null default 0 check (min_stock >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index inventory_products_est_idx on public.inventory_products(establishment_id, active);

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  product_id uuid not null references public.inventory_products(id) on delete cascade,
  type text not null check (type in ('in', 'out', 'adjustment')),
  quantity numeric(12, 3) not null check (quantity <> 0),
  reason text not null default '',
  appointment_id uuid references public.appointments(id) on delete set null,
  unit_cost_cents integer check (unit_cost_cents is null or unit_cost_cents >= 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (type = 'adjustment' or quantity > 0)
);
create index inventory_movements_product_idx on public.inventory_movements(product_id, created_at desc);
create index inventory_movements_est_idx on public.inventory_movements(establishment_id, created_at desc);

-- ─────────────────────────────────────────────────────────────────────────────
-- CRM / campanhas
-- ─────────────────────────────────────────────────────────────────────────────
create table public.crm_campaigns (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  name text not null,
  subject text not null,
  body text not null,
  segment text not null check (segment in ('inactive', 'birthday', 'all')),
  segment_days integer not null default 60 check (segment_days between 1 and 3650),
  promo_code text,
  status text not null default 'draft' check (status in ('draft', 'sent', 'failed')),
  recipients_count integer not null default 0,
  sent_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index crm_campaigns_est_idx on public.crm_campaigns(establishment_id, created_at desc);

create table public.crm_campaign_recipients (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.crm_campaigns(id) on delete cascade,
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  email citext not null,
  status text not null check (status in ('sent', 'failed')),
  error text,
  created_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- E-mails, verificações de cadastro e códigos OTP
-- ─────────────────────────────────────────────────────────────────────────────
create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  to_email citext not null,
  subject text not null,
  html text not null,
  text_content text not null default '',
  template text not null default '',
  status text not null default 'dev' check (status in ('sent', 'failed', 'dev')),
  provider text not null default 'console',
  error text,
  created_at timestamptz not null default now()
);
create index email_outbox_created_idx on public.email_outbox(created_at desc);

create table public.signup_verifications (
  id uuid primary key default gen_random_uuid(),
  token uuid not null unique default gen_random_uuid(),
  email citext not null,
  code_hash text not null,
  payload jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  verified_at timestamptz,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index signup_verifications_email_idx on public.signup_verifications(email, created_at desc);

create table public.email_codes (
  id uuid primary key default gen_random_uuid(),
  purpose text not null check (purpose in ('guest_booking', 'history_lookup', 'client_signup')),
  email citext not null,
  code_hash text not null,
  payload jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index email_codes_email_idx on public.email_codes(email, purpose, created_at desc);

-- Triggers de updated_at dos módulos premium
do $$
declare t text;
begin
  foreach t in array array['club_plans','client_club_subscriptions','inventory_products'] loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- Bucket público de imagens (logos, capas, fotos). Escrita apenas pelo servidor.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branding', 'branding', true, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'image/avif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
