-- EstiloFlow — schema principal multi-tenant
-- Convenções: UUIDs, timestamptz para instantes, datas locais em `date`,
-- horários semanais em `time` interpretados no fuso IANA do estabelecimento.

create extension if not exists pgcrypto with schema public;
create extension if not exists citext with schema public;
create extension if not exists btree_gist with schema public;
create extension if not exists unaccent with schema public;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Planos do SaaS
-- ─────────────────────────────────────────────────────────────────────────────
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  description text not null default '',
  price_cents integer not null check (price_cents >= 0),
  trial_days integer not null default 90 check (trial_days between 0 and 365),
  grace_days integer not null default 2 check (grace_days between 0 and 30),
  features jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.plans (slug, name, description, price_cents, trial_days, grace_days, features, sort_order)
values
  ('essencial', 'Essencial', 'Tudo para digitalizar a agenda e receber clientes online.',
   4990, 90, 2,
   '{"finance": false, "inventory": false, "club": false, "crm": false}'::jsonb, 1),
  ('premium', 'Premium', 'Gestão completa: financeiro, estoque, clube de assinaturas e CRM.',
   8990, 90, 2,
   '{"finance": true, "inventory": true, "club": true, "crm": true}'::jsonb, 2)
on conflict (slug) do nothing;

-- ─────────────────────────────────────────────────────────────────────────────
-- Estabelecimentos, assinatura SaaS e cobrança
-- ─────────────────────────────────────────────────────────────────────────────
create table public.establishments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete restrict,
  plan_id uuid not null references public.plans(id),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text not null default '',
  document text not null unique check (document ~ '^([0-9]{11}|[A-Z0-9]{14})$'),
  document_type text not null check (document_type in ('cpf', 'cnpj')),
  email citext not null,
  phone text not null,
  whatsapp text,
  instagram text,
  facebook text,
  website text,
  address_street text,
  address_number text,
  address_complement text,
  address_neighborhood text,
  address_city text,
  address_state text check (address_state is null or address_state ~ '^[A-Z]{2}$'),
  address_zip text,
  map_url text,
  logo_url text,
  cover_url text,
  primary_color text not null default '#5B2A4E' check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  secondary_color text not null default '#C98B6B' check (secondary_color ~ '^#[0-9A-Fa-f]{6}$'),
  background_color text not null default '#FAF7F2' check (background_color ~ '^#[0-9A-Fa-f]{6}$'),
  timezone text not null default 'America/Sao_Paulo',
  slot_interval_minutes integer not null default 30 check (slot_interval_minutes between 5 and 120),
  min_notice_minutes integer not null default 60 check (min_notice_minutes between 0 and 10080),
  cancel_window_minutes integer not null default 120 check (cancel_window_minutes between 0 and 10080),
  max_advance_days integer not null default 60 check (max_advance_days between 1 and 365),
  is_published boolean not null default false,
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index establishments_owner_idx on public.establishments(owner_id);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null unique references public.establishments(id) on delete cascade,
  plan_id uuid not null references public.plans(id),
  status text not null default 'trialing' check (status in ('trialing', 'active', 'overdue', 'blocked', 'canceled')),
  trial_granted boolean not null default false,
  trial_started_at timestamptz,
  trial_ends_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  grace_days integer not null default 2,
  canceled_at timestamptz,
  asaas_customer_id text,
  asaas_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Garante que o teste gratuito seja concedido uma única vez por CPF/CNPJ.
create table public.trial_grants (
  document_hash text primary key,
  first_establishment_id uuid references public.establishments(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.billing_invoices (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  subscription_id uuid not null references public.subscriptions(id) on delete cascade,
  plan_id uuid not null references public.plans(id),
  description text not null,
  amount_cents integer not null check (amount_cents >= 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'overdue', 'canceled')),
  due_date date not null,
  paid_at timestamptz,
  period_start date,
  period_end date,
  checkout_url text,
  asaas_payment_id text unique,
  attempt integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index billing_invoices_est_idx on public.billing_invoices(establishment_id, status);

create table public.asaas_webhook_events (
  event_id text primary key,
  event_type text not null,
  payload jsonb not null,
  processed_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Perfis, administradores da plataforma e vínculos
-- ─────────────────────────────────────────────────────────────────────────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email citext,
  phone text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Equipe e catálogo
-- ─────────────────────────────────────────────────────────────────────────────
create table public.professionals (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  first_name text not null,
  last_name text not null default '',
  email citext not null,
  whatsapp text,
  bio text not null default '',
  photo_url text,
  color text not null default '#5B2A4E' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (establishment_id, email)
);
create index professionals_est_idx on public.professionals(establishment_id);
create index professionals_user_idx on public.professionals(user_id);

create table public.establishment_members (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'professional')),
  professional_id uuid references public.professionals(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (establishment_id, user_id)
);
create index establishment_members_user_idx on public.establishment_members(user_id);
create unique index establishment_members_professional_idx
  on public.establishment_members(professional_id) where professional_id is not null;

create table public.professional_invites (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  professional_id uuid not null references public.professionals(id) on delete cascade,
  email citext not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index professional_invites_prof_idx on public.professional_invites(professional_id);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  description text not null default '',
  duration_minutes integer not null check (duration_minutes between 5 and 600),
  price_cents integer not null check (price_cents >= 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index services_est_idx on public.services(establishment_id);

create table public.professional_services (
  professional_id uuid not null references public.professionals(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  primary key (professional_id, service_id)
);
create index professional_services_service_idx on public.professional_services(service_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- Funcionamento, agenda e bloqueios
-- ─────────────────────────────────────────────────────────────────────────────
create table public.business_hours (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  opens_at time not null,
  closes_at time not null,
  check (closes_at > opens_at)
);
create index business_hours_est_idx on public.business_hours(establishment_id, weekday);

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  name text not null,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index payment_methods_est_idx on public.payment_methods(establishment_id);

-- Turnos do profissional. Um intervalo (almoço/pausa) pode ser informado
-- dentro do turno; vários turnos no mesmo dia representam janelas separadas.
create table public.professional_shifts (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  professional_id uuid not null references public.professionals(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  starts_at time not null,
  ends_at time not null,
  break_start time,
  break_end time,
  check (ends_at > starts_at),
  check ((break_start is null) = (break_end is null)),
  check (break_start is null or (break_start >= starts_at and break_end <= ends_at and break_end > break_start))
);
create index professional_shifts_prof_idx on public.professional_shifts(professional_id, weekday);

create table public.schedule_blocks (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  professional_id uuid references public.professionals(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index schedule_blocks_est_idx on public.schedule_blocks(establishment_id, starts_at);
create index schedule_blocks_prof_idx on public.schedule_blocks(professional_id, starts_at);

create table public.holidays (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  date date not null,
  name text not null default '',
  created_at timestamptz not null default now(),
  unique (establishment_id, date)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Clientes, agendamentos e fila de espera
-- ─────────────────────────────────────────────────────────────────────────────
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  profile_id uuid references auth.users(id) on delete set null,
  name text not null,
  birthdate date,
  phone text,
  email citext,
  notes text not null default '',
  tags text[] not null default '{}',
  accepts_marketing boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (phone is not null or email is not null)
);
create index clients_est_idx on public.clients(establishment_id);
create index clients_profile_idx on public.clients(profile_id);
create index clients_email_idx on public.clients(establishment_id, lower(email::text));
create index clients_phone_idx on public.clients(establishment_id, phone);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  professional_id uuid not null references public.professionals(id) on delete restrict,
  service_id uuid not null references public.services(id) on delete restrict,
  client_id uuid not null references public.clients(id) on delete restrict,
  service_name text not null,
  duration_minutes integer not null check (duration_minutes > 0),
  price_cents integer not null check (price_cents >= 0),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'canceled', 'no_show')),
  source text not null default 'panel' check (source in ('public', 'panel', 'professional', 'walkin')),
  notes text not null default '',
  manage_token_hash text unique,
  client_confirmed_at timestamptz,
  confirmation_sent_at timestamptz,
  reminder_sent_at timestamptz,
  canceled_at timestamptz,
  canceled_by text check (canceled_by is null or canceled_by in ('client', 'establishment', 'professional', 'system')),
  cancel_reason text,
  reschedule_count integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

-- Impede sobreposição de horários no banco, inclusive sob concorrência.
alter table public.appointments
  add constraint appointments_no_overlap
  exclude using gist (
    professional_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('scheduled', 'completed'));

create index appointments_est_starts_idx on public.appointments(establishment_id, starts_at);
create index appointments_prof_starts_idx on public.appointments(professional_id, starts_at);
create index appointments_client_idx on public.appointments(client_id);
create index appointments_status_idx on public.appointments(establishment_id, status);

create table public.queue_entries (
  id uuid primary key default gen_random_uuid(),
  establishment_id uuid not null references public.establishments(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  client_name text not null,
  client_phone text,
  service_id uuid references public.services(id) on delete set null,
  professional_id uuid references public.professionals(id) on delete set null,
  status text not null default 'waiting' check (status in ('waiting', 'in_service', 'done', 'left')),
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index queue_entries_est_idx on public.queue_entries(establishment_id, status, created_at);

-- Triggers de updated_at
do $$
declare t text;
begin
  foreach t in array array[
    'plans','establishments','subscriptions','billing_invoices','profiles','professionals',
    'services','clients','appointments','queue_entries'
  ] loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;
