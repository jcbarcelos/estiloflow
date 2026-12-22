-- EstiloFlow — funções de autorização, acesso, cadastro, cobrança e gatilhos

-- ─────────────────────────────────────────────────────────────────────────────
-- Utilidades
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.slugify(p_text text)
returns text language sql stable set search_path = public, extensions as $$
  select coalesce(
    nullif(trim(both '-' from regexp_replace(lower(unaccent(coalesce(p_text, ''))), '[^a-z0-9]+', '-', 'g')), ''),
    'estabelecimento'
  );
$$;

create or replace function public.hash_token(p_token text)
returns text language sql immutable set search_path = public, extensions as $$
  select encode(digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256'), 'hex');
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Helpers de RLS / autorização
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;

create or replace function public.is_est_member(p_establishment_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.establishment_members
    where establishment_id = p_establishment_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_est_owner(p_establishment_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.establishment_members
    where establishment_id = p_establishment_id and user_id = auth.uid() and role = 'owner'
  );
$$;

create or replace function public.professional_id_for(p_establishment_id uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select professional_id from public.establishment_members
  where establishment_id = p_establishment_id and user_id = auth.uid() and role = 'professional'
  limit 1;
$$;

create or replace function public.plan_features_for(p_establishment_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(p.features, '{}'::jsonb)
  from public.establishments e
  join public.subscriptions s on s.establishment_id = e.id
  join public.plans p on p.id = coalesce(s.plan_id, e.plan_id)
  where e.id = p_establishment_id;
$$;

create or replace function public.establishment_has_feature(p_establishment_id uuid, p_feature text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((public.plan_features_for(p_establishment_id) ->> p_feature)::boolean, false);
$$;

-- Estado de acesso calculado sempre a partir das datas (não confia em relógio
-- do cliente nem em status desatualizado). `grace_days` padrão = 2.
create or replace function public.establishment_access_state(p_establishment_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_est public.establishments%rowtype;
  v_sub public.subscriptions%rowtype;
  v_plan public.plans%rowtype;
  v_now timestamptz := now();
  v_phase text;
  v_allowed boolean := false;
  v_ends timestamptz;
  v_grace_until timestamptz;
  v_features jsonb := '{}'::jsonb;
  v_grace int := 2;
begin
  select * into v_est from public.establishments where id = p_establishment_id;
  if not found then
    return jsonb_build_object('phase', 'not_found', 'allowed', false);
  end if;

  select * into v_sub from public.subscriptions where establishment_id = p_establishment_id;
  select * into v_plan from public.plans where id = coalesce(v_sub.plan_id, v_est.plan_id);
  if found then v_features := coalesce(v_plan.features, '{}'::jsonb); end if;

  if v_sub.id is null then
    return jsonb_build_object(
      'phase', 'blocked', 'allowed', false, 'features', v_features,
      'plan_slug', coalesce(v_plan.slug, ''), 'plan_name', coalesce(v_plan.name, ''),
      'price_cents', coalesce(v_plan.price_cents, 0), 'server_now', v_now,
      'status', 'blocked', 'grace_days', 2
    );
  end if;

  v_grace := greatest(coalesce(v_sub.grace_days, 2), 0);

  if v_sub.status = 'canceled' then
    v_phase := 'canceled';
    v_ends := case when v_sub.current_period_end is not null and v_sub.current_period_end > v_now
                   then v_sub.current_period_end else v_now end;
    v_grace_until := v_ends;
  elsif v_sub.current_period_end is not null
        and v_sub.current_period_end + make_interval(days => v_grace) >= v_now then
    v_ends := v_sub.current_period_end;
    v_grace_until := v_ends + make_interval(days => v_grace);
    v_phase := case when v_now <= v_ends then 'active' else 'grace' end;
    v_allowed := true;
  elsif v_sub.trial_ends_at is not null
        and v_sub.trial_ends_at + make_interval(days => v_grace) >= v_now then
    v_ends := v_sub.trial_ends_at;
    v_grace_until := v_ends + make_interval(days => v_grace);
    v_phase := case when v_now <= v_ends then 'trialing' else 'grace' end;
    v_allowed := true;
  else
    v_phase := 'blocked';
    v_ends := coalesce(v_sub.current_period_end, v_sub.trial_ends_at);
    v_grace_until := case when v_ends is null then null else v_ends + make_interval(days => v_grace) end;
  end if;

  return jsonb_build_object(
    'phase', v_phase,
    'allowed', v_allowed,
    'on_trial', v_phase = 'trialing',
    'trial_granted', v_sub.trial_granted,
    'trial_ends_at', v_sub.trial_ends_at,
    'current_period_end', v_sub.current_period_end,
    'ends_at', v_ends,
    'grace_until', v_grace_until,
    'grace_days', v_grace,
    'server_now', v_now,
    'plan_slug', coalesce(v_plan.slug, ''),
    'plan_name', coalesce(v_plan.name, ''),
    'price_cents', coalesce(v_plan.price_cents, 0),
    'features', v_features,
    'trial_days', coalesce(v_plan.trial_days, 90),
    'status', v_sub.status
  );
end;
$$;

create or replace function public.establishment_has_access(p_establishment_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((public.establishment_access_state(p_establishment_id) ->> 'allowed')::boolean, false);
$$;

-- Contexto do usuário autenticado para a interface (não expõe dados de terceiros).
create or replace function public.get_my_context()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'user_id', auth.uid(),
    'email', (select email::text from auth.users where id = auth.uid()),
    'platform_admin', public.is_platform_admin(),
    'memberships', coalesce((
      select jsonb_agg(jsonb_build_object(
        'establishment_id', m.establishment_id,
        'role', m.role,
        'professional_id', m.professional_id,
        'establishment', jsonb_build_object(
          'id', e.id, 'name', e.name, 'slug', e.slug, 'logo_url', e.logo_url,
          'primary_color', e.primary_color, 'secondary_color', e.secondary_color,
          'timezone', e.timezone, 'is_published', e.is_published,
          'onboarding_completed_at', e.onboarding_completed_at
        ),
        'access', public.establishment_access_state(e.id)
      ) order by m.created_at)
      from public.establishment_members m
      join public.establishments e on e.id = m.establishment_id
      where m.user_id = auth.uid()
    ), '[]'::jsonb)
  );
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Perfil criado automaticamente para todo usuário do Supabase Auth
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    new.email,
    nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'phone', ''), '[^0-9]', '', 'g'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_auth_user();

-- ─────────────────────────────────────────────────────────────────────────────
-- Criação do estabelecimento (chamada apenas pelo servidor, após validar OTP)
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.create_establishment_for_owner(
  p_user_id uuid,
  p_name text,
  p_document text,
  p_document_type text,
  p_email text,
  p_phone text,
  p_instagram text,
  p_plan_slug text,
  p_slug text default null
) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_plan public.plans%rowtype;
  v_doc text := upper(regexp_replace(coalesce(p_document, ''), '[^0-9A-Za-z]', '', 'g'));
  v_doc_hash text;
  v_trial_granted boolean := false;
  v_base_slug text;
  v_slug text;
  v_i int := 1;
  v_est_id uuid;
  v_sub_id uuid;
  v_now timestamptz := now();
  v_tz text := 'America/Sao_Paulo';
  v_year int;
  v_trial_ends timestamptz;
  v_day record;
begin
  if p_user_id is null then raise exception 'USUARIO_INVALIDO'; end if;
  select * into v_plan from public.plans where slug = p_plan_slug and is_active;
  if not found then raise exception 'PLANO_INVALIDO'; end if;
  if p_document_type = 'cpf' and v_doc !~ '^[0-9]{11}$' then raise exception 'DOCUMENTO_INVALIDO'; end if;
  if p_document_type = 'cnpj' and v_doc !~ '^[A-Z0-9]{12}[0-9]{2}$' then raise exception 'DOCUMENTO_INVALIDO'; end if;
  if exists (select 1 from public.establishments where document = v_doc) then raise exception 'DOCUMENTO_JA_CADASTRADO'; end if;
  if exists (select 1 from public.establishments where owner_id = p_user_id) then raise exception 'PROPRIETARIO_JA_POSSUI_ESTABELECIMENTO'; end if;

  v_base_slug := public.slugify(coalesce(nullif(trim(p_slug), ''), p_name));
  v_slug := v_base_slug;
  while exists (select 1 from public.establishments where slug = v_slug) loop
    v_i := v_i + 1;
    v_slug := v_base_slug || '-' || v_i;
  end loop;

  v_doc_hash := public.hash_token('trial:' || v_doc);
  select not exists (select 1 from public.trial_grants where document_hash = v_doc_hash) into v_trial_granted;

  insert into public.establishments (
    owner_id, plan_id, name, slug, document, document_type, email, phone, instagram, timezone
  ) values (
    p_user_id, v_plan.id, trim(p_name), v_slug, v_doc, p_document_type, trim(p_email),
    regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), nullif(trim(coalesce(p_instagram, '')), ''), v_tz
  ) returning id into v_est_id;

  if v_trial_granted and v_plan.trial_days > 0 then
    v_trial_ends := v_now + make_interval(days => v_plan.trial_days);
    insert into public.trial_grants (document_hash, first_establishment_id)
      values (v_doc_hash, v_est_id) on conflict (document_hash) do nothing;
  else
    v_trial_granted := false;
    v_trial_ends := v_now; -- sem novo teste: 2 dias de tolerância para regularizar
  end if;

  insert into public.subscriptions (
    establishment_id, plan_id, status, trial_granted, trial_started_at, trial_ends_at, grace_days
  ) values (
    v_est_id, v_plan.id, 'trialing', v_trial_granted, v_now, v_trial_ends, v_plan.grace_days
  ) returning id into v_sub_id;

  insert into public.establishment_members (establishment_id, user_id, role)
  values (v_est_id, p_user_id, 'owner');

  -- Funcionamento padrão (editável): seg–sex 09h–12h e 13h–18h; sáb 09h–13h.
  for v_day in select generate_series(1, 5) as wd loop
    insert into public.business_hours (establishment_id, weekday, opens_at, closes_at)
    values (v_est_id, v_day.wd, '09:00', '12:00'), (v_est_id, v_day.wd, '13:00', '18:00');
  end loop;
  insert into public.business_hours (establishment_id, weekday, opens_at, closes_at)
  values (v_est_id, 6, '09:00', '13:00');

  insert into public.payment_methods (establishment_id, name, sort_order) values
    (v_est_id, 'Pix', 1), (v_est_id, 'Dinheiro', 2),
    (v_est_id, 'Cartão de crédito', 3), (v_est_id, 'Cartão de débito', 4);

  insert into public.finance_categories (establishment_id, name, kind) values
    (v_est_id, 'Serviços', 'income'), (v_est_id, 'Clube de assinaturas', 'income'),
    (v_est_id, 'Produtos', 'expense'), (v_est_id, 'Aluguel', 'expense'),
    (v_est_id, 'Marketing', 'expense'), (v_est_id, 'Outros', 'expense');

  -- Feriados nacionais fixos do ano corrente e do próximo.
  v_year := extract(year from (v_now at time zone v_tz))::int;
  for v_i in 0..1 loop
    insert into public.holidays (establishment_id, date, name) values
      (v_est_id, make_date(v_year + v_i, 1, 1), 'Confraternização Universal'),
      (v_est_id, make_date(v_year + v_i, 4, 21), 'Tiradentes'),
      (v_est_id, make_date(v_year + v_i, 5, 1), 'Dia do Trabalho'),
      (v_est_id, make_date(v_year + v_i, 9, 7), 'Independência do Brasil'),
      (v_est_id, make_date(v_year + v_i, 10, 12), 'Nossa Senhora Aparecida'),
      (v_est_id, make_date(v_year + v_i, 11, 2), 'Finados'),
      (v_est_id, make_date(v_year + v_i, 11, 15), 'Proclamação da República'),
      (v_est_id, make_date(v_year + v_i, 11, 20), 'Dia da Consciência Negra'),
      (v_est_id, make_date(v_year + v_i, 12, 25), 'Natal')
    on conflict (establishment_id, date) do nothing;
  end loop;

  return jsonb_build_object(
    'establishment_id', v_est_id,
    'subscription_id', v_sub_id,
    'slug', v_slug,
    'trial_granted', v_trial_granted,
    'trial_ends_at', v_trial_ends,
    'plan_slug', v_plan.slug
  );
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Cobrança do SaaS
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.refresh_subscription_status(p_establishment_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_state jsonb;
  v_sub public.subscriptions%rowtype;
  v_new text;
begin
  select * into v_sub from public.subscriptions where establishment_id = p_establishment_id for update;
  if not found then return null; end if;
  if v_sub.status = 'canceled' then return 'canceled'; end if;
  v_state := public.establishment_access_state(p_establishment_id);
  v_new := case v_state ->> 'phase'
    when 'trialing' then 'trialing'
    when 'active' then 'active'
    when 'grace' then 'overdue'
    else 'blocked'
  end;
  if v_new <> v_sub.status then
    update public.subscriptions set status = v_new where id = v_sub.id;
  end if;
  return v_new;
end;
$$;

create or replace function public.refresh_all_subscription_statuses()
returns integer language plpgsql security definer set search_path = public as $$
declare v_count int := 0; v_id uuid;
begin
  for v_id in select establishment_id from public.subscriptions where status <> 'canceled' loop
    perform public.refresh_subscription_status(v_id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- Marca a fatura como paga e estende o período da assinatura.
create or replace function public.apply_invoice_payment(p_invoice_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_inv public.billing_invoices%rowtype;
  v_sub public.subscriptions%rowtype;
  v_start timestamptz;
  v_end timestamptz;
begin
  select * into v_inv from public.billing_invoices where id = p_invoice_id for update;
  if not found then raise exception 'FATURA_NAO_ENCONTRADA'; end if;
  if v_inv.status = 'paid' then
    return jsonb_build_object('already_paid', true, 'invoice_id', v_inv.id);
  end if;

  select * into v_sub from public.subscriptions where id = v_inv.subscription_id for update;
  if not found then raise exception 'ASSINATURA_NAO_ENCONTRADA'; end if;

  v_start := greatest(now(), coalesce(v_sub.current_period_end, now()));
  v_end := v_start + make_interval(months => 1);

  update public.billing_invoices
    set status = 'paid', paid_at = now(), period_start = v_start::date, period_end = v_end::date
    where id = v_inv.id;

  update public.subscriptions
    set status = 'active',
        plan_id = v_inv.plan_id,
        current_period_start = v_start,
        current_period_end = v_end,
        trial_ends_at = case when trial_ends_at is not null and trial_ends_at > now() then now() else trial_ends_at end,
        canceled_at = null
    where id = v_sub.id;

  update public.establishments set plan_id = v_inv.plan_id where id = v_inv.establishment_id;

  return jsonb_build_object(
    'already_paid', false, 'invoice_id', v_inv.id,
    'period_start', v_start, 'period_end', v_end, 'plan_id', v_inv.plan_id
  );
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Validações de agenda
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.validate_business_hours()
returns trigger language plpgsql set search_path = public as $$
begin
  if exists (
    select 1 from public.business_hours b
    where b.establishment_id = new.establishment_id and b.weekday = new.weekday
      and b.id is distinct from new.id
      and b.opens_at < new.closes_at and b.closes_at > new.opens_at
  ) then
    raise exception 'HORARIOS_SOBREPOSTOS';
  end if;
  return new;
end;
$$;

create trigger business_hours_validate
  before insert or update on public.business_hours
  for each row execute function public.validate_business_hours();

create or replace function public.validate_professional_shift()
returns trigger language plpgsql set search_path = public as $$
begin
  -- O turno precisa estar integralmente coberto pela união dos períodos de
  -- funcionamento daquele dia (o estabelecimento pode ter pausa de almoço).
  if (new.ends_at - new.starts_at) <> coalesce((
    select sum(least(b.closes_at, new.ends_at) - greatest(b.opens_at, new.starts_at))
    from public.business_hours b
    where b.establishment_id = new.establishment_id and b.weekday = new.weekday
      and b.opens_at < new.ends_at and b.closes_at > new.starts_at
  ), interval '0') then
    raise exception 'TURNO_FORA_DO_FUNCIONAMENTO';
  end if;
  if exists (
    select 1 from public.professional_shifts s
    where s.professional_id = new.professional_id and s.weekday = new.weekday
      and s.id is distinct from new.id
      and s.starts_at < new.ends_at and s.ends_at > new.starts_at
  ) then
    raise exception 'TURNOS_SOBREPOSTOS';
  end if;
  return new;
end;
$$;

create trigger professional_shifts_validate
  before insert or update on public.professional_shifts
  for each row execute function public.validate_professional_shift();

create or replace function public.validate_appointment()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.professionals where id = new.professional_id and establishment_id = new.establishment_id) then
    raise exception 'PROFISSIONAL_INVALIDO';
  end if;
  if not exists (select 1 from public.services where id = new.service_id and establishment_id = new.establishment_id) then
    raise exception 'SERVICO_INVALIDO';
  end if;
  if not exists (select 1 from public.clients where id = new.client_id and establishment_id = new.establishment_id) then
    raise exception 'CLIENTE_INVALIDO';
  end if;
  if tg_op = 'INSERT' or new.service_id <> old.service_id or new.professional_id <> old.professional_id then
    if not exists (
      select 1 from public.professional_services
      where professional_id = new.professional_id and service_id = new.service_id
    ) then
      raise exception 'PROFISSIONAL_NAO_HABILITADO';
    end if;
  end if;
  if tg_op = 'UPDATE' and old.status = 'completed' and new.status <> 'completed' then
    raise exception 'ATENDIMENTO_CONCLUIDO_IMUTAVEL';
  end if;
  return new;
end;
$$;

create trigger appointments_validate
  before insert or update on public.appointments
  for each row execute function public.validate_appointment();

-- Receita de serviço: lançada somente quando o atendimento é concluído.
-- Atendimentos cobertos pelo clube não geram receita de serviço (a receita do
-- clube é reconhecida no pagamento da mensalidade).
create or replace function public.handle_appointment_finance()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_cat uuid;
  v_tz text;
  v_covered boolean;
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status is distinct from 'completed') then
    select coalesce(covered_by_club, false) into v_covered from public.appointments where id = new.id;
    if not v_covered and new.price_cents > 0 then
      insert into public.finance_categories (establishment_id, name, kind)
      values (new.establishment_id, 'Serviços', 'income')
      on conflict (establishment_id, kind, name) do nothing;
      select id into v_cat from public.finance_categories
        where establishment_id = new.establishment_id and kind = 'income' and name = 'Serviços';
      select timezone into v_tz from public.establishments where id = new.establishment_id;
      insert into public.finance_entries (
        establishment_id, type, category_id, description, amount_cents, occurred_on,
        appointment_id, origin, created_by
      ) values (
        new.establishment_id, 'income', v_cat,
        'Atendimento: ' || new.service_name || ' — ' || (select name from public.clients where id = new.client_id),
        new.price_cents, (now() at time zone coalesce(v_tz, 'America/Sao_Paulo'))::date,
        new.id, 'service', new.created_by
      ) on conflict (appointment_id) where (origin = 'service' and appointment_id is not null) do nothing;
    end if;
  end if;

  -- Cancelamento de agendamento coberto por plano de créditos devolve o crédito.
  if new.status = 'canceled' and tg_op = 'UPDATE' and old.status = 'scheduled'
     and coalesce(old.covered_by_club, false) and old.club_subscription_id is not null then
    update public.client_club_subscriptions s
      set credits_remaining = coalesce(s.credits_remaining, 0) + 1
      where s.id = old.club_subscription_id
        and exists (select 1 from public.club_plans p where p.id = s.club_plan_id and p.benefit_type = 'credits');
  end if;

  return new;
end;
$$;

create trigger appointments_finance
  after insert or update of status on public.appointments
  for each row execute function public.handle_appointment_finance();

-- ─────────────────────────────────────────────────────────────────────────────
-- Estoque: movimentações atualizam o saldo atomicamente
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.apply_inventory_movement()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_delta numeric(12, 3);
  v_new numeric(12, 3);
begin
  v_delta := case new.type when 'in' then new.quantity when 'out' then -new.quantity else new.quantity end;
  update public.inventory_products
    set stock_quantity = stock_quantity + v_delta
    where id = new.product_id and establishment_id = new.establishment_id
    returning stock_quantity into v_new;
  if not found then
    raise exception 'PRODUTO_INVALIDO';
  end if;
  if v_new < 0 then
    raise exception 'ESTOQUE_INSUFICIENTE';
  end if;
  return new;
end;
$$;

create trigger inventory_movements_apply
  after insert on public.inventory_movements
  for each row execute function public.apply_inventory_movement();

-- ─────────────────────────────────────────────────────────────────────────────
-- Perfil do profissional (autoedição)
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.update_professional_self(
  p_professional_id uuid,
  p_first_name text,
  p_last_name text,
  p_whatsapp text,
  p_bio text,
  p_photo_url text default null
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.establishment_members
    where professional_id = p_professional_id and user_id = auth.uid() and role = 'professional'
  ) then
    raise exception 'SEM_PERMISSAO';
  end if;
  if char_length(trim(coalesce(p_first_name, ''))) < 2 then
    raise exception 'NOME_INVALIDO';
  end if;
  update public.professionals
    set first_name = trim(p_first_name),
        last_name = trim(coalesce(p_last_name, '')),
        whatsapp = nullif(regexp_replace(coalesce(p_whatsapp, ''), '[^0-9]', '', 'g'), ''),
        bio = trim(coalesce(p_bio, '')),
        photo_url = coalesce(nullif(trim(coalesce(p_photo_url, '')), ''), photo_url)
    where id = p_professional_id;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Permissões de execução
-- ─────────────────────────────────────────────────────────────────────────────
revoke all on function public.create_establishment_for_owner(uuid, text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_establishment_for_owner(uuid, text, text, text, text, text, text, text, text) to service_role;

revoke all on function public.refresh_subscription_status(uuid) from public, anon, authenticated;
revoke all on function public.refresh_all_subscription_statuses() from public, anon, authenticated;
revoke all on function public.apply_invoice_payment(uuid) from public, anon, authenticated;
grant execute on function public.refresh_subscription_status(uuid) to service_role;
grant execute on function public.refresh_all_subscription_statuses() to service_role;
grant execute on function public.apply_invoice_payment(uuid) to service_role;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.handle_appointment_finance() from public, anon, authenticated;
revoke all on function public.apply_inventory_movement() from public, anon, authenticated;

grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.is_est_member(uuid) to authenticated;
grant execute on function public.is_est_owner(uuid) to authenticated;
grant execute on function public.professional_id_for(uuid) to authenticated;
grant execute on function public.plan_features_for(uuid) to authenticated;
grant execute on function public.establishment_has_feature(uuid, text) to authenticated;
grant execute on function public.establishment_access_state(uuid) to authenticated;
grant execute on function public.establishment_has_access(uuid) to authenticated, anon;
grant execute on function public.get_my_context() to authenticated;
grant execute on function public.update_professional_self(uuid, text, text, text, text, text) to authenticated;
