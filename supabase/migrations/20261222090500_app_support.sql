-- EstiloFlow — apoio à interface: troca de plano pelo proprietário

create or replace function public.change_my_plan(p_plan_slug text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_est uuid;
  v_sub public.subscriptions%rowtype;
  v_plan public.plans%rowtype;
  v_changed boolean := false;
begin
  if v_uid is null then raise exception 'SEM_PERMISSAO'; end if;
  select establishment_id into v_est
    from public.establishment_members
    where user_id = v_uid and role = 'owner'
    limit 1;
  if v_est is null then raise exception 'SEM_PERMISSAO'; end if;

  select * into v_plan from public.plans where slug = p_plan_slug and is_active;
  if not found then raise exception 'PLANO_INVALIDO'; end if;

  select * into v_sub from public.subscriptions where establishment_id = v_est for update;
  if not found then raise exception 'ASSINATURA_NAO_ENCONTRADA'; end if;

  if v_sub.plan_id is distinct from v_plan.id then
    v_changed := true;
    update public.subscriptions
      set plan_id = v_plan.id, grace_days = v_plan.grace_days
      where id = v_sub.id;
    update public.establishments set plan_id = v_plan.id where id = v_est;
    -- Faturas pendentes do plano anterior deixam de valer para evitar cobrança
    -- com valor/plano divergentes da assinatura atual.
    update public.billing_invoices
      set status = 'canceled'
      where establishment_id = v_est and status = 'pending' and plan_id <> v_plan.id;
  end if;

  return jsonb_build_object(
    'changed', v_changed,
    'plan_slug', v_plan.slug,
    'plan_name', v_plan.name,
    'plan_id', v_plan.id
  );
end;
$$;

revoke all on function public.change_my_plan(text) from public, anon;
grant execute on function public.change_my_plan(text) to authenticated;

-- Estado de acesso também pode ser consultado pelo proprietário autenticado
-- (usado para atualizar a tela de assinatura); já concedido em 90200.
