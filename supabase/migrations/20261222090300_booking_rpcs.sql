-- EstiloFlow — disponibilidade, agendamentos e área pública

-- ─────────────────────────────────────────────────────────────────────────────
-- Página pública do estabelecimento (somente se publicada e com acesso ativo)
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.get_public_establishment(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', e.id, 'name', e.name, 'slug', e.slug, 'description', e.description,
    'logo_url', e.logo_url, 'cover_url', e.cover_url,
    'primary_color', e.primary_color, 'secondary_color', e.secondary_color,
    'background_color', e.background_color, 'timezone', e.timezone,
    'phone', e.phone, 'whatsapp', e.whatsapp, 'email', e.email::text,
    'instagram', e.instagram, 'facebook', e.facebook, 'website', e.website,
    'address', jsonb_build_object(
      'street', e.address_street, 'number', e.address_number, 'complement', e.address_complement,
      'neighborhood', e.address_neighborhood, 'city', e.address_city,
      'state', e.address_state, 'zip', e.address_zip
    ),
    'map_url', e.map_url,
    'payment_methods', (
      select coalesce(jsonb_agg(jsonb_build_object('id', pm.id, 'name', pm.name) order by pm.sort_order, pm.name), '[]'::jsonb)
      from public.payment_methods pm where pm.establishment_id = e.id and pm.active
    ),
    'services', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', s.name, 'description', s.description,
        'duration_minutes', s.duration_minutes, 'price_cents', s.price_cents,
        'professional_ids', (
          select coalesce(jsonb_agg(ps.professional_id), '[]'::jsonb)
          from public.professional_services ps
          join public.professionals p2 on p2.id = ps.professional_id and p2.active
          where ps.service_id = s.id
        )
      ) order by s.sort_order, s.name), '[]'::jsonb)
      from public.services s where s.establishment_id = e.id and s.active
    ),
    'professionals', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'first_name', p.first_name, 'last_name', p.last_name,
        'bio', p.bio, 'photo_url', p.photo_url, 'color', p.color,
        'service_ids', (
          select coalesce(jsonb_agg(ps.service_id), '[]'::jsonb)
          from public.professional_services ps where ps.professional_id = p.id
        )
      ) order by p.sort_order, p.first_name), '[]'::jsonb)
      from public.professionals p where p.establishment_id = e.id and p.active
    ),
    'business_hours', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'weekday', b.weekday, 'opens_at', to_char(b.opens_at, 'HH24:MI'), 'closes_at', to_char(b.closes_at, 'HH24:MI')
      ) order by b.weekday, b.opens_at), '[]'::jsonb)
      from public.business_hours b where b.establishment_id = e.id
    ),
    'upcoming_holidays', (
      select coalesce(jsonb_agg(jsonb_build_object('date', h.date, 'name', h.name) order by h.date), '[]'::jsonb)
      from public.holidays h
      where h.establishment_id = e.id and h.date >= (now() at time zone e.timezone)::date
        and h.date <= (now() at time zone e.timezone)::date + e.max_advance_days
    ),
    'booking_rules', jsonb_build_object(
      'min_notice_minutes', e.min_notice_minutes,
      'cancel_window_minutes', e.cancel_window_minutes,
      'max_advance_days', e.max_advance_days,
      'slot_interval_minutes', e.slot_interval_minutes
    )
  )
  from public.establishments e
  where e.slug = p_slug and e.is_published and public.establishment_has_access(e.id);
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Horários disponíveis: interseção funcionamento × turnos × pausas − bloqueios
-- − feriados − agendamentos existentes − antecedência mínima.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.get_available_slots(
  p_establishment_id uuid,
  p_service_id uuid,
  p_professional_id uuid,
  p_date date,
  p_exclude_appointment_id uuid default null
) returns table (professional_id uuid, starts_at timestamptz, ends_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  v_est public.establishments%rowtype;
  v_svc public.services%rowtype;
  v_prof public.professionals%rowtype;
  v_shift public.professional_shifts%rowtype;
  v_bh public.business_hours%rowtype;
  v_seg record;
  v_tz text;
  v_dow int;
  v_today date;
  v_min_start timestamptz;
  v_dur interval;
  v_s time;
  v_e time;
  v_local timestamp;
  v_end_local timestamp;
  v_start timestamptz;
  v_end timestamptz;
  v_seen timestamptz[] := '{}';
begin
  if p_establishment_id is null or p_service_id is null or p_date is null then return; end if;

  select * into v_est from public.establishments where id = p_establishment_id;
  if not found or not v_est.is_published or not public.establishment_has_access(v_est.id) then return; end if;

  select * into v_svc from public.services
    where id = p_service_id and establishment_id = v_est.id and active;
  if not found then return; end if;

  v_tz := coalesce(v_est.timezone, 'America/Sao_Paulo');
  v_today := (now() at time zone v_tz)::date;
  if p_date < v_today or p_date > v_today + v_est.max_advance_days then return; end if;
  if exists (select 1 from public.holidays h where h.establishment_id = v_est.id and h.date = p_date) then return; end if;

  v_dow := extract(dow from p_date)::int;
  v_min_start := now() + make_interval(mins => v_est.min_notice_minutes);
  v_dur := make_interval(mins => v_svc.duration_minutes);

  for v_prof in
    select p.* from public.professionals p
    where p.establishment_id = v_est.id and p.active
      and (p_professional_id is null or p.id = p_professional_id)
      and exists (
        select 1 from public.professional_services ps
        where ps.professional_id = p.id and ps.service_id = v_svc.id
      )
    order by p.sort_order, p.first_name
  loop
    -- Deduplicação por profissional: cada um tem sua própria grade de horários.
    v_seen := '{}';
    for v_shift in
      select * from public.professional_shifts s
      where s.professional_id = v_prof.id and s.weekday = v_dow
    loop
      for v_seg in
        select * from (values
          (v_shift.starts_at, coalesce(v_shift.break_start, v_shift.ends_at)),
          (coalesce(v_shift.break_end, v_shift.ends_at), v_shift.ends_at)
        ) as seg(s, e)
      loop
        if v_seg.e <= v_seg.s then continue; end if;
        for v_bh in
          select * from public.business_hours b
          where b.establishment_id = v_est.id and b.weekday = v_dow
            and b.opens_at < v_seg.e and b.closes_at > v_seg.s
        loop
          v_s := greatest(v_seg.s, v_bh.opens_at);
          v_e := least(v_seg.e, v_bh.closes_at);
          if v_e - v_s < v_dur then continue; end if;

          v_local := p_date + v_s;
          while v_local + v_dur <= p_date + v_e loop
            v_start := v_local at time zone v_tz;
            v_end_local := v_local + v_dur;
            v_end := v_end_local at time zone v_tz;

            if v_start >= v_min_start
               and not (v_start = any(v_seen))
               and not exists (
                 select 1 from public.appointments a
                 where a.professional_id = v_prof.id
                   and a.status in ('scheduled', 'completed')
                   and a.id is distinct from p_exclude_appointment_id
                   and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(v_start, v_end, '[)')
               )
               and not exists (
                 select 1 from public.schedule_blocks b
                 where b.establishment_id = v_est.id
                   and (b.professional_id is null or b.professional_id = v_prof.id)
                   and tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(v_start, v_end, '[)')
               )
            then
              v_seen := array_append(v_seen, v_start);
              professional_id := v_prof.id;
              starts_at := v_start;
              ends_at := v_end;
              return next;
            end if;
            v_local := v_local + make_interval(mins => v_est.slot_interval_minutes);
          end loop;
        end loop;
      end loop;
    end loop;
  end loop;
  return;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Helpers internos de cliente e clube
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.resolve_club_coverage(
  p_establishment_id uuid, p_client_id uuid, p_service_id uuid, p_today date
) returns table (covered boolean, subscription_id uuid)
language plpgsql security definer set search_path = public as $$
declare
  v_sub public.client_club_subscriptions%rowtype;
  v_plan public.club_plans%rowtype;
  v_has_restriction boolean;
  v_eligible boolean;
begin
  covered := false;
  subscription_id := null;

  select s.* into v_sub from public.client_club_subscriptions s
    join public.club_plans p on p.id = s.club_plan_id
    where s.establishment_id = p_establishment_id and s.client_id = p_client_id
      and s.status = 'active' and p.active
      and p_today between s.current_period_start and s.current_period_end
    order by s.created_at desc limit 1
    for update of s;
  if not found then return next; return; end if;

  select * into v_plan from public.club_plans where id = v_sub.club_plan_id;
  select exists (select 1 from public.club_plan_services cps where cps.club_plan_id = v_plan.id) into v_has_restriction;
  if v_has_restriction then
    select exists (
      select 1 from public.club_plan_services cps
      where cps.club_plan_id = v_plan.id and cps.service_id = p_service_id
    ) into v_eligible;
  else
    v_eligible := true;
  end if;
  if not v_eligible then return next; return; end if;

  if v_plan.benefit_type = 'unlimited' then
    covered := true; subscription_id := v_sub.id;
  elsif coalesce(v_sub.credits_remaining, 0) > 0 then
    update public.client_club_subscriptions
      set credits_remaining = credits_remaining - 1
      where id = v_sub.id;
    covered := true; subscription_id := v_sub.id;
  end if;
  return next;
end;
$$;

create or replace function public.find_or_create_client(
  p_establishment_id uuid, p_name text, p_birthdate date, p_phone text, p_email text, p_profile_id uuid
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_client public.clients%rowtype;
  v_id uuid;
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), '');
  v_email citext := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_name text := trim(coalesce(p_name, ''));
begin
  if char_length(v_name) < 2 then raise exception 'NOME_INVALIDO'; end if;
  if v_phone is null and v_email is null then raise exception 'CONTATO_OBRIGATORIO'; end if;

  if v_email is not null then
    select * into v_client from public.clients c
      where c.establishment_id = p_establishment_id and lower(c.email::text) = v_email::text
      order by (c.profile_id is not distinct from p_profile_id) desc, c.created_at
      limit 1;
  end if;
  if v_client.id is null and v_phone is not null then
    select * into v_client from public.clients c
      where c.establishment_id = p_establishment_id and c.phone = v_phone
      order by (c.profile_id is not distinct from p_profile_id) desc, c.created_at
      limit 1;
  end if;

  if v_client.id is not null then
    update public.clients set
      name = v_name,
      birthdate = coalesce(v_client.birthdate, p_birthdate),
      phone = coalesce(v_phone, v_client.phone),
      email = coalesce(v_email, v_client.email),
      profile_id = coalesce(v_client.profile_id, p_profile_id)
    where id = v_client.id
    returning id into v_id;
  else
    insert into public.clients (establishment_id, profile_id, name, birthdate, phone, email)
    values (p_establishment_id, p_profile_id, v_name, p_birthdate, v_phone, v_email)
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Criação pública de agendamento (visitante ou cliente autenticado)
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.create_public_booking(
  p_establishment_id uuid,
  p_service_id uuid,
  p_professional_id uuid,
  p_starts_at timestamptz,
  p_client_name text,
  p_birthdate date,
  p_phone text,
  p_email text,
  p_notes text default ''
) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_est public.establishments%rowtype;
  v_svc public.services%rowtype;
  v_prof public.professionals%rowtype;
  v_client_id uuid;
  v_covered boolean := false;
  v_club_sub_id uuid;
  v_today date;
  v_end timestamptz;
  v_token text;
  v_appt_id uuid;
  v_profile uuid := auth.uid();
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), '');
begin
  select * into v_est from public.establishments where id = p_establishment_id;
  if not found or not v_est.is_published or not public.establishment_has_access(v_est.id) then
    raise exception 'ESTABELECIMENTO_INDISPONIVEL';
  end if;
  if p_starts_at is null then raise exception 'HORARIO_INDISPONIVEL'; end if;
  if p_birthdate is null then raise exception 'DATA_NASCIMENTO_OBRIGATORIA'; end if;
  if p_birthdate > current_date or p_birthdate < date '1900-01-01' then raise exception 'DATA_NASCIMENTO_INVALIDA'; end if;

  select * into v_svc from public.services where id = p_service_id and establishment_id = v_est.id and active;
  if not found then raise exception 'SERVICO_INVALIDO'; end if;
  select * into v_prof from public.professionals where id = p_professional_id and establishment_id = v_est.id and active;
  if not found then raise exception 'PROFISSIONAL_INVALIDO'; end if;
  if not exists (select 1 from public.professional_services where professional_id = v_prof.id and service_id = v_svc.id) then
    raise exception 'PROFISSIONAL_NAO_HABILITADO';
  end if;

  if not exists (
    select 1 from public.get_available_slots(
      v_est.id, v_svc.id, v_prof.id, (p_starts_at at time zone coalesce(v_est.timezone, 'America/Sao_Paulo'))::date, null
    ) s where s.starts_at = p_starts_at
  ) then
    raise exception 'HORARIO_INDISPONIVEL';
  end if;

  v_client_id := public.find_or_create_client(v_est.id, p_client_name, p_birthdate, v_phone, v_email, v_profile);
  v_today := (now() at time zone coalesce(v_est.timezone, 'America/Sao_Paulo'))::date;
  select c.covered, c.subscription_id into v_covered, v_club_sub_id
    from public.resolve_club_coverage(v_est.id, v_client_id, v_svc.id, v_today) c;

  v_end := p_starts_at + make_interval(mins => v_svc.duration_minutes);
  v_token := encode(gen_random_bytes(24), 'hex');

  begin
    insert into public.appointments (
      establishment_id, professional_id, service_id, client_id, service_name, duration_minutes,
      price_cents, starts_at, ends_at, status, source, notes, manage_token_hash,
      covered_by_club, club_subscription_id, created_by
    ) values (
      v_est.id, v_prof.id, v_svc.id, v_client_id, v_svc.name, v_svc.duration_minutes,
      v_svc.price_cents, p_starts_at, v_end, 'scheduled', 'public', left(coalesce(p_notes, ''), 500),
      public.hash_token(v_token), v_covered, v_club_sub_id, v_profile
    ) returning id into v_appt_id;
  exception when exclusion_violation or unique_violation then
    raise exception 'HORARIO_INDISPONIVEL';
  end;

  return jsonb_build_object(
    'appointment_id', v_appt_id, 'manage_token', v_token, 'status', 'scheduled',
    'starts_at', p_starts_at, 'ends_at', v_end, 'service_name', v_svc.name,
    'price_cents', v_svc.price_cents, 'covered_by_club', v_covered,
    'client_id', v_client_id, 'professional_id', v_prof.id
  );
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Consulta e gestão por token (visitante / link no e-mail)
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.get_booking_by_token(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', a.id, 'status', a.status, 'starts_at', a.starts_at, 'ends_at', a.ends_at,
    'service_id', a.service_id, 'professional_id', a.professional_id,
    'service_name', a.service_name, 'duration_minutes', a.duration_minutes,
    'price_cents', a.price_cents, 'covered_by_club', a.covered_by_club,
    'professional_name', trim(p.first_name || ' ' || p.last_name),
    'client_name', c.name, 'client_confirmed_at', a.client_confirmed_at,
    'notes', a.notes, 'reschedule_count', a.reschedule_count, 'created_at', a.created_at,
    'canceled_at', a.canceled_at, 'canceled_by', a.canceled_by,
    'establishment', jsonb_build_object(
      'id', e.id, 'name', e.name, 'slug', e.slug, 'logo_url', e.logo_url,
      'primary_color', e.primary_color, 'secondary_color', e.secondary_color,
      'background_color', e.background_color, 'timezone', e.timezone,
      'phone', e.phone, 'whatsapp', e.whatsapp,
      'address_street', e.address_street, 'address_number', e.address_number,
      'address_neighborhood', e.address_neighborhood, 'address_city', e.address_city,
      'address_state', e.address_state, 'cancel_window_minutes', e.cancel_window_minutes,
      'min_notice_minutes', e.min_notice_minutes, 'max_advance_days', e.max_advance_days,
      'slot_interval_minutes', e.slot_interval_minutes
    )
  )
  from public.appointments a
  join public.professionals p on p.id = a.professional_id
  join public.clients c on c.id = a.client_id
  join public.establishments e on e.id = a.establishment_id
  where a.manage_token_hash = public.hash_token(p_token)
  limit 1;
$$;

create or replace function public.confirm_booking_by_token(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  update public.appointments
    set client_confirmed_at = coalesce(client_confirmed_at, now())
    where manage_token_hash = public.hash_token(p_token) and status = 'scheduled'
    returning id into v_id;
  if v_id is null then raise exception 'AGENDAMENTO_NAO_ENCONTRADO'; end if;
  return public.get_booking_by_token(p_token);
end;
$$;

create or replace function public.cancel_booking_by_token(p_token text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_appt public.appointments%rowtype;
  v_est public.establishments%rowtype;
begin
  select * into v_appt from public.appointments
    where manage_token_hash = public.hash_token(p_token) for update;
  if not found then raise exception 'AGENDAMENTO_NAO_ENCONTRADO'; end if;
  if v_appt.status <> 'scheduled' then raise exception 'AGENDAMENTO_NAO_CANCELAVEL'; end if;
  select * into v_est from public.establishments where id = v_appt.establishment_id;
  if now() > v_appt.starts_at - make_interval(mins => v_est.cancel_window_minutes) then
    raise exception 'FORA_DO_PRAZO_DE_CANCELAMENTO';
  end if;
  update public.appointments
    set status = 'canceled', canceled_at = now(), canceled_by = 'client',
        cancel_reason = left(coalesce(p_reason, ''), 300)
    where id = v_appt.id;
  return public.get_booking_by_token(p_token);
end;
$$;

create or replace function public.reschedule_booking_by_token(p_token text, p_starts_at timestamptz)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_appt public.appointments%rowtype;
  v_est public.establishments%rowtype;
  v_svc public.services%rowtype;
  v_end timestamptz;
begin
  select * into v_appt from public.appointments
    where manage_token_hash = public.hash_token(p_token) for update;
  if not found then raise exception 'AGENDAMENTO_NAO_ENCONTRADO'; end if;
  if v_appt.status <> 'scheduled' then raise exception 'AGENDAMENTO_NAO_REMARCAVEL'; end if;
  if p_starts_at is null or p_starts_at = v_appt.starts_at then raise exception 'HORARIO_INDISPONIVEL'; end if;

  select * into v_est from public.establishments where id = v_appt.establishment_id;
  if not v_est.is_published or not public.establishment_has_access(v_est.id) then raise exception 'ESTABELECIMENTO_INDISPONIVEL'; end if;
  if now() > v_appt.starts_at - make_interval(mins => v_est.cancel_window_minutes) then
    raise exception 'FORA_DO_PRAZO_DE_REMARCACAO';
  end if;

  select * into v_svc from public.services where id = v_appt.service_id;
  if not exists (
    select 1 from public.get_available_slots(
      v_est.id, v_appt.service_id, v_appt.professional_id,
      (p_starts_at at time zone coalesce(v_est.timezone, 'America/Sao_Paulo'))::date, v_appt.id
    ) s where s.starts_at = p_starts_at
  ) then
    raise exception 'HORARIO_INDISPONIVEL';
  end if;

  v_end := p_starts_at + make_interval(mins => v_appt.duration_minutes);
  begin
    update public.appointments
      set starts_at = p_starts_at, ends_at = v_end, client_confirmed_at = null,
          confirmation_sent_at = null, reminder_sent_at = null,
          reschedule_count = reschedule_count + 1
      where id = v_appt.id;
  exception when exclusion_violation or unique_violation then
    raise exception 'HORARIO_INDISPONIVEL';
  end;
  return public.get_booking_by_token(p_token);
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Agendamento pelo painel (proprietário ou profissional para a própria agenda)
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.create_panel_booking(
  p_establishment_id uuid,
  p_service_id uuid,
  p_professional_id uuid,
  p_starts_at timestamptz,
  p_client_name text,
  p_phone text default null,
  p_email text default null,
  p_birthdate date default null,
  p_notes text default '',
  p_client_id uuid default null
) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid uuid := auth.uid();
  v_member public.establishment_members%rowtype;
  v_est public.establishments%rowtype;
  v_svc public.services%rowtype;
  v_prof public.professionals%rowtype;
  v_client_id uuid;
  v_covered boolean := false;
  v_club_sub_id uuid;
  v_today date;
  v_end timestamptz;
  v_token text;
  v_appt_id uuid;
  v_source text;
  v_name text := trim(coalesce(p_client_name, ''));
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), '');
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  if v_uid is null then raise exception 'SEM_PERMISSAO'; end if;
  select * into v_member from public.establishment_members
    where establishment_id = p_establishment_id and user_id = v_uid;
  if not found then raise exception 'SEM_PERMISSAO'; end if;
  if v_member.role = 'professional' and v_member.professional_id is distinct from p_professional_id then
    raise exception 'SEM_PERMISSAO';
  end if;
  v_source := case when v_member.role = 'professional' then 'professional' else 'panel' end;

  select * into v_est from public.establishments where id = p_establishment_id;
  if not found or not v_est.is_published or not public.establishment_has_access(v_est.id) then
    raise exception 'ACESSO_BLOQUEADO';
  end if;
  if p_starts_at is null then raise exception 'HORARIO_INDISPONIVEL'; end if;

  select * into v_svc from public.services where id = p_service_id and establishment_id = p_establishment_id and active;
  if not found then raise exception 'SERVICO_INVALIDO'; end if;
  select * into v_prof from public.professionals where id = p_professional_id and establishment_id = p_establishment_id and active;
  if not found then raise exception 'PROFISSIONAL_INVALIDO'; end if;
  if not exists (select 1 from public.professional_services where professional_id = v_prof.id and service_id = v_svc.id) then
    raise exception 'PROFISSIONAL_NAO_HABILITADO';
  end if;
  if not exists (
    select 1 from public.get_available_slots(
      v_est.id, v_svc.id, v_prof.id, (p_starts_at at time zone coalesce(v_est.timezone, 'America/Sao_Paulo'))::date, null
    ) s where s.starts_at = p_starts_at
  ) then
    raise exception 'HORARIO_INDISPONIVEL';
  end if;

  if p_client_id is not null then
    select id into v_client_id from public.clients where id = p_client_id and establishment_id = p_establishment_id;
    if v_client_id is null then raise exception 'CLIENTE_INVALIDO'; end if;
    if v_name = '' then select name into v_name from public.clients where id = v_client_id; end if;
  else
    v_client_id := public.find_or_create_client(v_est.id, v_name, p_birthdate, v_phone, v_email, null);
  end if;

  v_today := (now() at time zone coalesce(v_est.timezone, 'America/Sao_Paulo'))::date;
  select c.covered, c.subscription_id into v_covered, v_club_sub_id
    from public.resolve_club_coverage(v_est.id, v_client_id, v_svc.id, v_today) c;

  v_end := p_starts_at + make_interval(mins => v_svc.duration_minutes);
  v_token := encode(gen_random_bytes(24), 'hex');

  begin
    insert into public.appointments (
      establishment_id, professional_id, service_id, client_id, service_name, duration_minutes,
      price_cents, starts_at, ends_at, status, source, notes, manage_token_hash,
      covered_by_club, club_subscription_id, created_by
    ) values (
      v_est.id, v_prof.id, v_svc.id, v_client_id, v_svc.name, v_svc.duration_minutes,
      v_svc.price_cents, p_starts_at, v_end, 'scheduled', v_source, left(coalesce(p_notes, ''), 500),
      public.hash_token(v_token), v_covered, v_club_sub_id, v_uid
    ) returning id into v_appt_id;
  exception when exclusion_violation or unique_violation then
    raise exception 'HORARIO_INDISPONIVEL';
  end;

  return jsonb_build_object(
    'appointment_id', v_appt_id, 'manage_token', v_token, 'status', 'scheduled',
    'starts_at', p_starts_at, 'ends_at', v_end, 'service_name', v_svc.name,
    'price_cents', v_svc.price_cents, 'covered_by_club', v_covered,
    'client_id', v_client_id, 'professional_id', v_prof.id
  );
end;
$$;

create or replace function public.update_appointment_status(
  p_appointment_id uuid, p_status text, p_reason text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_appt public.appointments%rowtype;
  v_member public.establishment_members%rowtype;
  v_by text;
begin
  if v_uid is null then raise exception 'SEM_PERMISSAO'; end if;
  if p_status not in ('completed', 'canceled', 'no_show') then raise exception 'STATUS_INVALIDO'; end if;

  select * into v_appt from public.appointments where id = p_appointment_id for update;
  if not found then raise exception 'AGENDAMENTO_NAO_ENCONTRADO'; end if;
  select * into v_member from public.establishment_members
    where establishment_id = v_appt.establishment_id and user_id = v_uid;
  if not found then raise exception 'SEM_PERMISSAO'; end if;
  if v_member.role = 'professional' and v_member.professional_id is distinct from v_appt.professional_id then
    raise exception 'SEM_PERMISSAO';
  end if;

  if v_appt.status = p_status then
    return jsonb_build_object('id', v_appt.id, 'status', v_appt.status);
  end if;
  if v_appt.status <> 'scheduled' then raise exception 'TRANSICAO_INVALIDA'; end if;

  if p_status <> 'canceled' and not public.establishment_has_access(v_appt.establishment_id) then
    raise exception 'ACESSO_BLOQUEADO';
  end if;

  v_by := case when v_member.role = 'owner' then 'establishment' else 'professional' end;
  update public.appointments
    set status = p_status,
        canceled_at = case when p_status = 'canceled' then now() else canceled_at end,
        canceled_by = case when p_status = 'canceled' then v_by else canceled_by end,
        cancel_reason = case when p_status = 'canceled' then left(coalesce(p_reason, ''), 300) else cancel_reason end
    where id = v_appt.id;

  return jsonb_build_object('id', v_appt.id, 'status', p_status);
end;
$$;

create or replace function public.reschedule_appointment_panel(p_appointment_id uuid, p_starts_at timestamptz)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_appt public.appointments%rowtype;
  v_member public.establishment_members%rowtype;
  v_est public.establishments%rowtype;
  v_end timestamptz;
begin
  if v_uid is null or p_starts_at is null then raise exception 'SEM_PERMISSAO'; end if;
  select * into v_appt from public.appointments where id = p_appointment_id for update;
  if not found then raise exception 'AGENDAMENTO_NAO_ENCONTRADO'; end if;
  select * into v_member from public.establishment_members
    where establishment_id = v_appt.establishment_id and user_id = v_uid;
  if not found then raise exception 'SEM_PERMISSAO'; end if;
  if v_member.role = 'professional' and v_member.professional_id is distinct from v_appt.professional_id then
    raise exception 'SEM_PERMISSAO';
  end if;
  if v_appt.status <> 'scheduled' then raise exception 'AGENDAMENTO_NAO_REMARCAVEL'; end if;

  select * into v_est from public.establishments where id = v_appt.establishment_id;
  if not v_est.is_published or not public.establishment_has_access(v_est.id) then raise exception 'ACESSO_BLOQUEADO'; end if;
  if p_starts_at = v_appt.starts_at then raise exception 'HORARIO_INDISPONIVEL'; end if;
  if not exists (
    select 1 from public.get_available_slots(
      v_est.id, v_appt.service_id, v_appt.professional_id,
      (p_starts_at at time zone coalesce(v_est.timezone, 'America/Sao_Paulo'))::date, v_appt.id
    ) s where s.starts_at = p_starts_at
  ) then
    raise exception 'HORARIO_INDISPONIVEL';
  end if;

  v_end := p_starts_at + make_interval(mins => v_appt.duration_minutes);
  begin
    update public.appointments
      set starts_at = p_starts_at, ends_at = v_end, client_confirmed_at = null,
          confirmation_sent_at = null, reminder_sent_at = null,
          reschedule_count = reschedule_count + 1
      where id = v_appt.id;
  exception when exclusion_violation or unique_violation then
    raise exception 'HORARIO_INDISPONIVEL';
  end;
  return jsonb_build_object('id', v_appt.id, 'starts_at', p_starts_at, 'ends_at', v_end);
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Área do cliente autenticado (Supabase Auth)
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.get_my_bookings()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'status', a.status, 'starts_at', a.starts_at, 'ends_at', a.ends_at,
    'service_id', a.service_id, 'professional_id', a.professional_id,
    'service_name', a.service_name, 'duration_minutes', a.duration_minutes,
    'price_cents', a.price_cents, 'covered_by_club', a.covered_by_club,
    'professional_name', trim(p.first_name || ' ' || p.last_name),
    'client_confirmed_at', a.client_confirmed_at, 'canceled_at', a.canceled_at,
    'establishment', jsonb_build_object(
      'id', e.id, 'name', e.name, 'slug', e.slug, 'logo_url', e.logo_url,
      'primary_color', e.primary_color, 'secondary_color', e.secondary_color,
      'background_color', e.background_color, 'timezone', e.timezone,
      'phone', e.phone, 'whatsapp', e.whatsapp,
      'cancel_window_minutes', e.cancel_window_minutes,
      'min_notice_minutes', e.min_notice_minutes, 'max_advance_days', e.max_advance_days,
      'slot_interval_minutes', e.slot_interval_minutes
    )
  ) order by a.starts_at desc), '[]'::jsonb)
  from public.appointments a
  join public.clients c on c.id = a.client_id
  join public.professionals p on p.id = a.professional_id
  join public.establishments e on e.id = a.establishment_id
  where c.profile_id = auth.uid()
  limit 200;
$$;

create or replace function public.client_confirm_booking(p_appointment_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.appointments a
    set client_confirmed_at = coalesce(a.client_confirmed_at, now())
    from public.clients c
    where a.id = p_appointment_id and c.id = a.client_id and c.profile_id = auth.uid()
      and a.status = 'scheduled';
  if not found then raise exception 'AGENDAMENTO_NAO_ENCONTRADO'; end if;
end;
$$;

create or replace function public.client_cancel_booking(p_appointment_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_appt public.appointments%rowtype;
  v_est public.establishments%rowtype;
begin
  select a.* into v_appt from public.appointments a
    join public.clients c on c.id = a.client_id
    where a.id = p_appointment_id and c.profile_id = auth.uid()
    for update of a;
  if not found then raise exception 'AGENDAMENTO_NAO_ENCONTRADO'; end if;
  if v_appt.status <> 'scheduled' then raise exception 'AGENDAMENTO_NAO_CANCELAVEL'; end if;
  select * into v_est from public.establishments where id = v_appt.establishment_id;
  if now() > v_appt.starts_at - make_interval(mins => v_est.cancel_window_minutes) then
    raise exception 'FORA_DO_PRAZO_DE_CANCELAMENTO';
  end if;
  update public.appointments
    set status = 'canceled', canceled_at = now(), canceled_by = 'client',
        cancel_reason = left(coalesce(p_reason, ''), 300)
    where id = v_appt.id;
end;
$$;

create or replace function public.client_reschedule_booking(p_appointment_id uuid, p_starts_at timestamptz)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_appt public.appointments%rowtype;
  v_est public.establishments%rowtype;
  v_end timestamptz;
begin
  if p_starts_at is null then raise exception 'HORARIO_INDISPONIVEL'; end if;
  select a.* into v_appt from public.appointments a
    join public.clients c on c.id = a.client_id
    where a.id = p_appointment_id and c.profile_id = auth.uid()
    for update of a;
  if not found then raise exception 'AGENDAMENTO_NAO_ENCONTRADO'; end if;
  if v_appt.status <> 'scheduled' then raise exception 'AGENDAMENTO_NAO_REMARCAVEL'; end if;
  select * into v_est from public.establishments where id = v_appt.establishment_id;
  if not public.establishment_has_access(v_est.id) or not v_est.is_published then raise exception 'ESTABELECIMENTO_INDISPONIVEL'; end if;
  if now() > v_appt.starts_at - make_interval(mins => v_est.cancel_window_minutes) then
    raise exception 'FORA_DO_PRAZO_DE_REMARCACAO';
  end if;
  if p_starts_at = v_appt.starts_at or not exists (
    select 1 from public.get_available_slots(
      v_est.id, v_appt.service_id, v_appt.professional_id,
      (p_starts_at at time zone coalesce(v_est.timezone, 'America/Sao_Paulo'))::date, v_appt.id
    ) s where s.starts_at = p_starts_at
  ) then
    raise exception 'HORARIO_INDISPONIVEL';
  end if;

  v_end := p_starts_at + make_interval(mins => v_appt.duration_minutes);
  begin
    update public.appointments
      set starts_at = p_starts_at, ends_at = v_end, client_confirmed_at = null,
          confirmation_sent_at = null, reminder_sent_at = null,
          reschedule_count = reschedule_count + 1
      where id = v_appt.id;
  exception when exclusion_violation or unique_violation then
    raise exception 'HORARIO_INDISPONIVEL';
  end;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Permissões
-- ─────────────────────────────────────────────────────────────────────────────
revoke all on function public.resolve_club_coverage(uuid, uuid, uuid, date) from public, anon, authenticated;
revoke all on function public.find_or_create_client(uuid, text, date, text, text, uuid) from public, anon, authenticated;
revoke all on function public.get_booking_by_token(text) from public;
revoke all on function public.confirm_booking_by_token(text) from public;
revoke all on function public.cancel_booking_by_token(text, text) from public;
revoke all on function public.reschedule_booking_by_token(text, timestamptz) from public;

grant execute on function public.get_public_establishment(text) to anon, authenticated;
grant execute on function public.get_available_slots(uuid, uuid, uuid, date, uuid) to anon, authenticated;
grant execute on function public.create_public_booking(uuid, uuid, uuid, timestamptz, text, date, text, text, text) to anon, authenticated;
grant execute on function public.get_booking_by_token(text) to anon, authenticated;
grant execute on function public.confirm_booking_by_token(text) to anon, authenticated;
grant execute on function public.cancel_booking_by_token(text, text) to anon, authenticated;
grant execute on function public.reschedule_booking_by_token(text, timestamptz) to anon, authenticated;
grant execute on function public.create_panel_booking(uuid, uuid, uuid, timestamptz, text, text, text, date, text, uuid) to authenticated;
grant execute on function public.update_appointment_status(uuid, text, text) to authenticated;
grant execute on function public.reschedule_appointment_panel(uuid, timestamptz) to authenticated;
grant execute on function public.get_my_bookings() to authenticated;
grant execute on function public.client_confirm_booking(uuid) to authenticated;
grant execute on function public.client_cancel_booking(uuid, text) to authenticated;
grant execute on function public.client_reschedule_booking(uuid, timestamptz) to authenticated;
