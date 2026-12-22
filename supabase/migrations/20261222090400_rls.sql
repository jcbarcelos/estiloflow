-- EstiloFlow — Row Level Security

do $$
declare t text;
begin
  foreach t in array array[
    'plans','establishments','subscriptions','trial_grants','billing_invoices','asaas_webhook_events',
    'profiles','platform_admins','professionals','establishment_members','professional_invites',
    'services','professional_services','business_hours','payment_methods','professional_shifts',
    'schedule_blocks','holidays','clients','appointments','queue_entries',
    'club_plans','club_plan_services','client_club_subscriptions','club_subscription_payments',
    'finance_categories','finance_entries','inventory_products','inventory_movements',
    'crm_campaigns','crm_campaign_recipients','email_outbox','signup_verifications','email_codes'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Planos do SaaS (leitura pública dos ativos; escrita apenas platform_admin)
-- ─────────────────────────────────────────────────────────────────────────────
create policy plans_public_read on public.plans for select to anon, authenticated
  using (is_active or public.is_platform_admin());
create policy plans_admin_write on public.plans for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- ─────────────────────────────────────────────────────────────────────────────
-- Estabelecimento, assinatura e faturas
-- ─────────────────────────────────────────────────────────────────────────────
create policy establishments_member_read on public.establishments for select to authenticated
  using (public.is_est_member(id) or public.is_platform_admin());
create policy establishments_owner_update on public.establishments for update to authenticated
  using (public.is_est_owner(id)) with check (public.is_est_owner(id) and owner_id = auth.uid());
create policy establishments_admin_all on public.establishments for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- O proprietário só pode alterar colunas cadastrais; plano, documento e
-- proprietário ficam protegidos por privilégio de coluna.
revoke update on public.establishments from authenticated;
grant update (
  name, slug, description, email, phone, whatsapp, instagram, facebook, website,
  address_street, address_number, address_complement, address_neighborhood,
  address_city, address_state, address_zip, map_url, logo_url, cover_url,
  primary_color, secondary_color, background_color, timezone,
  slot_interval_minutes, min_notice_minutes, cancel_window_minutes, max_advance_days,
  is_published, onboarding_completed_at
) on public.establishments to authenticated;

create policy subscriptions_owner_read on public.subscriptions for select to authenticated
  using (public.is_est_owner(establishment_id) or public.is_platform_admin());
create policy subscriptions_admin_all on public.subscriptions for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

create policy billing_invoices_owner_read on public.billing_invoices for select to authenticated
  using (public.is_est_owner(establishment_id) or public.is_platform_admin());
create policy billing_invoices_admin_all on public.billing_invoices for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

create policy webhook_events_admin_read on public.asaas_webhook_events for select to authenticated
  using (public.is_platform_admin());
create policy trial_grants_admin_read on public.trial_grants for select to authenticated
  using (public.is_platform_admin());

-- ─────────────────────────────────────────────────────────────────────────────
-- Perfis e vínculos
-- ─────────────────────────────────────────────────────────────────────────────
create policy profiles_self_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_platform_admin());
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy platform_admins_self_read on public.platform_admins for select to authenticated
  using (user_id = auth.uid());

create policy members_self_or_owner_read on public.establishment_members for select to authenticated
  using (user_id = auth.uid() or public.is_est_owner(establishment_id) or public.is_platform_admin());
create policy members_admin_all on public.establishment_members for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- ─────────────────────────────────────────────────────────────────────────────
-- Equipe, convites e catálogo
-- ─────────────────────────────────────────────────────────────────────────────
create policy professionals_member_read on public.professionals for select to authenticated
  using (public.is_est_member(establishment_id) or public.is_platform_admin());
create policy professionals_owner_insert on public.professionals for insert to authenticated
  with check (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));
create policy professionals_owner_update on public.professionals for update to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id))
  with check (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));
create policy professionals_owner_delete on public.professionals for delete to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));

create policy invites_owner_all on public.professional_invites for all to authenticated
  using (public.is_est_owner(establishment_id)) with check (public.is_est_owner(establishment_id));

create policy services_member_read on public.services for select to authenticated
  using (public.is_est_member(establishment_id) or public.is_platform_admin());
create policy services_owner_insert on public.services for insert to authenticated
  with check (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));
create policy services_owner_update on public.services for update to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id))
  with check (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));
create policy services_owner_delete on public.services for delete to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));

create policy prof_services_member_read on public.professional_services for select to authenticated
  using (public.is_est_member(establishment_id) or public.is_platform_admin());
create policy prof_services_owner_insert on public.professional_services for insert to authenticated
  with check (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));
create policy prof_services_owner_update on public.professional_services for update to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id))
  with check (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));
create policy prof_services_owner_delete on public.professional_services for delete to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));

-- ─────────────────────────────────────────────────────────────────────────────
-- Funcionamento, pagamentos, turnos, bloqueios e feriados
-- ─────────────────────────────────────────────────────────────────────────────
create policy business_hours_member_read on public.business_hours for select to authenticated
  using (public.is_est_member(establishment_id) or public.is_platform_admin());
create policy business_hours_owner_insert on public.business_hours for insert to authenticated
  with check (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));
create policy business_hours_owner_update on public.business_hours for update to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id))
  with check (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));
create policy business_hours_owner_delete on public.business_hours for delete to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));

create policy payment_methods_member_read on public.payment_methods for select to authenticated
  using (public.is_est_member(establishment_id) or public.is_platform_admin());
create policy payment_methods_owner_insert on public.payment_methods for insert to authenticated
  with check (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));
create policy payment_methods_owner_update on public.payment_methods for update to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id))
  with check (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));
create policy payment_methods_owner_delete on public.payment_methods for delete to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));

create policy shifts_member_read on public.professional_shifts for select to authenticated
  using (public.is_est_member(establishment_id) or public.is_platform_admin());
create policy shifts_owner_insert on public.professional_shifts for insert to authenticated
  with check (
    ((public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id))
     or (professional_id = public.professional_id_for(establishment_id) and public.establishment_has_access(establishment_id)))
  );
create policy shifts_owner_update on public.professional_shifts for update to authenticated
  using (
    (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id))
    or (professional_id = public.professional_id_for(establishment_id) and public.establishment_has_access(establishment_id))
  ) with check (
    (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id))
    or (professional_id = public.professional_id_for(establishment_id) and public.establishment_has_access(establishment_id))
  );
create policy shifts_owner_delete on public.professional_shifts for delete to authenticated
  using (
    (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id))
    or (professional_id = public.professional_id_for(establishment_id) and public.establishment_has_access(establishment_id))
  );

create policy blocks_member_read on public.schedule_blocks for select to authenticated
  using (public.is_est_member(establishment_id) or public.is_platform_admin());
create policy blocks_owner_insert on public.schedule_blocks for insert to authenticated
  with check (
    (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id))
    or (professional_id = public.professional_id_for(establishment_id) and public.establishment_has_access(establishment_id))
  );
create policy blocks_owner_update on public.schedule_blocks for update to authenticated
  using (
    (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id))
    or (professional_id = public.professional_id_for(establishment_id) and public.establishment_has_access(establishment_id))
  ) with check (
    (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id))
    or (professional_id = public.professional_id_for(establishment_id) and public.establishment_has_access(establishment_id))
  );
create policy blocks_owner_delete on public.schedule_blocks for delete to authenticated
  using (
    (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id))
    or (professional_id = public.professional_id_for(establishment_id) and public.establishment_has_access(establishment_id))
  );

create policy holidays_member_read on public.holidays for select to authenticated
  using (public.is_est_member(establishment_id) or public.is_platform_admin());
create policy holidays_owner_insert on public.holidays for insert to authenticated
  with check (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));
create policy holidays_owner_update on public.holidays for update to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id))
  with check (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));
create policy holidays_owner_delete on public.holidays for delete to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));

-- ─────────────────────────────────────────────────────────────────────────────
-- Clientes, agendamentos e fila
-- ─────────────────────────────────────────────────────────────────────────────
create policy clients_member_read on public.clients for select to authenticated
  using (public.is_est_member(establishment_id) or public.is_platform_admin());
create policy clients_self_read on public.clients for select to authenticated
  using (profile_id = auth.uid());
create policy clients_member_insert on public.clients for insert to authenticated
  with check (public.is_est_member(establishment_id) and public.establishment_has_access(establishment_id));
create policy clients_member_update on public.clients for update to authenticated
  using (public.is_est_member(establishment_id) and public.establishment_has_access(establishment_id))
  with check (public.is_est_member(establishment_id) and public.establishment_has_access(establishment_id));
create policy clients_owner_delete on public.clients for delete to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));

-- Agendamentos: proprietário vê todos; profissional vê somente os seus.
-- Inserções e alterações passam exclusivamente pelas RPCs (security definer).
create policy appointments_read on public.appointments for select to authenticated
  using (
    public.is_est_owner(establishment_id)
    or public.is_platform_admin()
    or (public.professional_id_for(establishment_id) is not null
        and professional_id = public.professional_id_for(establishment_id))
  );

create policy queue_member_read on public.queue_entries for select to authenticated
  using (public.is_est_member(establishment_id) or public.is_platform_admin());
create policy queue_member_insert on public.queue_entries for insert to authenticated
  with check (public.is_est_member(establishment_id) and public.establishment_has_access(establishment_id));
create policy queue_member_update on public.queue_entries for update to authenticated
  using (public.is_est_member(establishment_id) and public.establishment_has_access(establishment_id))
  with check (public.is_est_member(establishment_id) and public.establishment_has_access(establishment_id));
create policy queue_owner_delete on public.queue_entries for delete to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_access(establishment_id));

-- ─────────────────────────────────────────────────────────────────────────────
-- Premium: clube, financeiro, estoque e CRM (somente proprietário + recurso)
-- ─────────────────────────────────────────────────────────────────────────────
create policy club_plans_read on public.club_plans for select to authenticated
  using ((public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'club')) or public.is_platform_admin());
create policy club_plans_write on public.club_plans for all to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'club') and public.establishment_has_access(establishment_id))
  with check (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'club') and public.establishment_has_access(establishment_id));

create policy club_plan_services_read on public.club_plan_services for select to authenticated
  using ((public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'club')) or public.is_platform_admin());
create policy club_plan_services_write on public.club_plan_services for all to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'club') and public.establishment_has_access(establishment_id))
  with check (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'club') and public.establishment_has_access(establishment_id));

create policy client_club_read on public.client_club_subscriptions for select to authenticated
  using ((public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'club')) or public.is_platform_admin());
create policy client_club_write on public.client_club_subscriptions for all to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'club') and public.establishment_has_access(establishment_id))
  with check (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'club') and public.establishment_has_access(establishment_id));

create policy club_payments_read on public.club_subscription_payments for select to authenticated
  using ((public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'club')) or public.is_platform_admin());
create policy club_payments_write on public.club_subscription_payments for all to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'club') and public.establishment_has_access(establishment_id))
  with check (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'club') and public.establishment_has_access(establishment_id));

create policy finance_categories_read on public.finance_categories for select to authenticated
  using ((public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'finance')) or public.is_platform_admin());
create policy finance_categories_write on public.finance_categories for all to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'finance') and public.establishment_has_access(establishment_id))
  with check (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'finance') and public.establishment_has_access(establishment_id));

create policy finance_entries_read on public.finance_entries for select to authenticated
  using ((public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'finance')) or public.is_platform_admin());
create policy finance_entries_write on public.finance_entries for all to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'finance') and public.establishment_has_access(establishment_id))
  with check (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'finance') and public.establishment_has_access(establishment_id));

create policy inventory_products_read on public.inventory_products for select to authenticated
  using ((public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'inventory')) or public.is_platform_admin());
create policy inventory_products_write on public.inventory_products for all to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'inventory') and public.establishment_has_access(establishment_id))
  with check (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'inventory') and public.establishment_has_access(establishment_id));

create policy inventory_movements_read on public.inventory_movements for select to authenticated
  using ((public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'inventory')) or public.is_platform_admin());
create policy inventory_movements_write on public.inventory_movements for all to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'inventory') and public.establishment_has_access(establishment_id))
  with check (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'inventory') and public.establishment_has_access(establishment_id));

create policy crm_campaigns_read on public.crm_campaigns for select to authenticated
  using ((public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'crm')) or public.is_platform_admin());
create policy crm_campaigns_write on public.crm_campaigns for all to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'crm') and public.establishment_has_access(establishment_id))
  with check (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'crm') and public.establishment_has_access(establishment_id));

create policy crm_recipients_read on public.crm_campaign_recipients for select to authenticated
  using ((public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'crm')) or public.is_platform_admin());
create policy crm_recipients_write on public.crm_campaign_recipients for all to authenticated
  using (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'crm') and public.establishment_has_access(establishment_id))
  with check (public.is_est_owner(establishment_id) and public.establishment_has_feature(establishment_id, 'crm') and public.establishment_has_access(establishment_id));

-- email_outbox, signup_verifications, email_codes e trial_grants já têm RLS
-- habilitada e nenhuma política: acesso somente via service_role no servidor.

-- ─────────────────────────────────────────────────────────────────────────────
-- Privilégios
-- ─────────────────────────────────────────────────────────────────────────────
grant usage on schema public to anon, authenticated, service_role;
grant select on public.plans to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;

-- Reaplica a restrição de colunas de establishments após o grant amplo acima:
-- plano, documento e proprietário nunca são alteráveis pelo cliente.
revoke update on public.establishments from authenticated;
grant update (
  name, slug, description, email, phone, whatsapp, instagram, facebook, website,
  address_street, address_number, address_complement, address_neighborhood,
  address_city, address_state, address_zip, map_url, logo_url, cover_url,
  primary_color, secondary_color, background_color, timezone,
  slot_interval_minutes, min_notice_minutes, cancel_window_minutes, max_advance_days,
  is_published, onboarding_completed_at
) on public.establishments to authenticated;
