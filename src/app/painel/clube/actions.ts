'use server';

import { revalidatePath } from 'next/cache';
import { runFormAction } from '@/lib/actions';
import { AppError } from '@/lib/errors';
import { requireOwnerAction } from '@/lib/guards';
import { addDaysKey, addMonthsKey, todayKey } from '@/lib/datetime';
import { createClient } from '@/lib/supabase/server';
import { isUuid, parseBRLToCents, parseIntSafe } from '@/lib/validation';

const BASE = '/painel/clube';

function revalidateClub() {
  revalidatePath(BASE);
  revalidatePath('/painel/clientes');
  revalidatePath('/painel/financeiro');
  revalidatePath('/painel');
}

async function estToday(supabase: Awaited<ReturnType<typeof createClient>>, estId: string): Promise<string> {
  const { data } = await supabase.from('establishments').select('timezone').eq('id', estId).single();
  return todayKey((data?.timezone as string | undefined) ?? 'America/Sao_Paulo');
}

function parsePlan(formData: FormData) {
  const name = String(formData.get('name') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim().slice(0, 500);
  const price = parseBRLToCents(formData.get('price'));
  const cycleMonths = parseIntSafe(formData.get('cycle_months'), 1);
  const benefitType = String(formData.get('benefit_type') ?? '');
  const credits = parseIntSafe(formData.get('credits_per_cycle'), 0);
  const sortOrder = parseIntSafe(formData.get('sort_order'), 0);
  const active = formData.get('active') === 'on' || formData.get('active') === 'true';

  if (name.length < 2 || name.length > 100) throw new AppError('NOME_INVALIDO');
  if (price === null || price < 0) throw new AppError('VALOR_INVALIDO');
  if (!Number.isInteger(cycleMonths) || cycleMonths < 1 || cycleMonths > 12) throw new AppError('DADOS_INVALIDOS');
  if (benefitType !== 'unlimited' && benefitType !== 'credits') throw new AppError('DADOS_INVALIDOS');
  if (benefitType === 'credits' && (credits < 1 || credits > 999)) throw new AppError('QUANTIDADE_INVALIDA');

  return {
    name,
    description,
    price_cents: price,
    cycle_months: cycleMonths,
    benefit_type: benefitType,
    credits_per_cycle: benefitType === 'credits' ? credits : null,
    sort_order: sortOrder,
    active,
  };
}

function parseServiceIds(formData: FormData): string[] {
  return Array.from(new Set(formData.getAll('service_ids').map((v) => String(v)).filter((v) => isUuid(v))));
}

async function savePlanServices(
  supabase: Awaited<ReturnType<typeof createClient>>,
  estId: string,
  planId: string,
  serviceIds: string[],
) {
  const { error: delError } = await supabase.from('club_plan_services').delete().eq('club_plan_id', planId).eq('establishment_id', estId);
  if (delError) throw delError;
  if (serviceIds.length === 0) return;
  const { data: valid } = await supabase.from('services').select('id').eq('establishment_id', estId).in('id', serviceIds);
  const ids = ((valid ?? []) as Array<{ id: string }>).map((s) => s.id);
  if (ids.length === 0) return;
  const { error } = await supabase
    .from('club_plan_services')
    .insert(ids.map((serviceId) => ({ club_plan_id: planId, service_id: serviceId, establishment_id: estId })));
  if (error) throw error;
}

export async function createClubPlanAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction({ feature: 'club' });
    const data = parsePlan(formData);
    const supabase = await createClient();
    const { data: created, error } = await supabase
      .from('club_plans')
      .insert({ establishment_id: estId, ...data })
      .select('id')
      .single();
    if (error) throw error;
    await savePlanServices(supabase, estId, created.id as string, parseServiceIds(formData));
    revalidateClub();
    return 'plano-clube-criado';
  });
}

export async function updateClubPlanAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction({ feature: 'club' });
    const id = String(formData.get('id') ?? '');
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const data = parsePlan(formData);
    const supabase = await createClient();
    const { data: plan, error } = await supabase
      .from('club_plans')
      .update(data)
      .eq('id', id)
      .eq('establishment_id', estId)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!plan) throw new AppError('NAO_ENCONTRADO');
    await savePlanServices(supabase, estId, id, parseServiceIds(formData));
    revalidateClub();
    return 'plano-clube-atualizado';
  });
}

export async function deleteClubPlanAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction({ feature: 'club' });
    const id = String(formData.get('id') ?? '');
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { error } = await supabase.from('club_plans').delete().eq('id', id).eq('establishment_id', estId);
    if (error) {
      if (error.code === '23503') throw new AppError('REGISTRO_EM_USO');
      throw error;
    }
    revalidateClub();
    return 'plano-clube-removido';
  });
}

/** Lança a receita da mensalidade no financeiro, quando o plano premium inclui o módulo. */
async function recordClubIncome(opts: {
  estId: string;
  userId: string;
  subscriptionId: string;
  amountCents: number;
  occurredOn: string;
  description: string;
  hasFinance: boolean;
}) {
  if (!opts.hasFinance || opts.amountCents <= 0) return;
  const supabase = await createClient();
  const { data: cat } = await supabase
    .from('finance_categories')
    .select('id')
    .eq('establishment_id', opts.estId)
    .eq('kind', 'income')
    .eq('name', 'Clube de assinaturas')
    .maybeSingle();
  let categoryId = cat?.id as string | undefined;
  if (!categoryId) {
    const { data: created } = await supabase
      .from('finance_categories')
      .insert({ establishment_id: opts.estId, kind: 'income', name: 'Clube de assinaturas' })
      .select('id')
      .single();
    categoryId = created?.id as string | undefined;
  }
  const { error } = await supabase.from('finance_entries').insert({
    establishment_id: opts.estId,
    type: 'income',
    category_id: categoryId ?? null,
    description: opts.description,
    amount_cents: opts.amountCents,
    occurred_on: opts.occurredOn,
    club_subscription_id: opts.subscriptionId,
    origin: 'club',
    notes: 'Mensalidade do clube de assinaturas',
    created_by: opts.userId,
  });
  if (error) console.error('[clube] falha ao lançar receita no financeiro', error.message);
}

export async function createSubscriberAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId, userId, membership } = await requireOwnerAction({ feature: 'club' });
    const clientId = String(formData.get('client_id') ?? '');
    const planId = String(formData.get('club_plan_id') ?? '');
    const paid = formData.get('paid') === 'on' || formData.get('paid') === 'true';
    const notes = String(formData.get('notes') ?? '').trim().slice(0, 300);
    if (!isUuid(clientId) || !isUuid(planId)) throw new AppError('DADOS_INVALIDOS');

    const supabase = await createClient();
    const [{ data: client }, { data: plan }] = await Promise.all([
      supabase.from('clients').select('id,name').eq('id', clientId).eq('establishment_id', estId).maybeSingle(),
      supabase.from('club_plans').select('id,name,price_cents,cycle_months,benefit_type,credits_per_cycle,active').eq('id', planId).eq('establishment_id', estId).maybeSingle(),
    ]);
    if (!client) throw new AppError('CLIENTE_INVALIDO');
    if (!plan) throw new AppError('NAO_ENCONTRADO');

    const today = await estToday(supabase, estId);
    const periodEnd = addDaysKey(addMonthsKey(today, plan.cycle_months as number), -1);

    const { data: created, error } = await supabase
      .from('client_club_subscriptions')
      .insert({
        establishment_id: estId,
        club_plan_id: planId,
        client_id: clientId,
        status: 'active',
        started_at: today,
        current_period_start: today,
        current_period_end: periodEnd,
        credits_remaining: plan.benefit_type === 'credits' ? (plan.credits_per_cycle as number) : null,
        price_cents: plan.price_cents,
      })
      .select('id')
      .single();
    if (error) {
      if (error.code === '23505') throw new AppError('CLIENTE_JA_POSSUI_CLUBE');
      throw error;
    }

    if (paid && created?.id) {
      const { error: payError } = await supabase.from('club_subscription_payments').insert({
        establishment_id: estId,
        club_subscription_id: created.id,
        amount_cents: plan.price_cents,
        paid_at: new Date().toISOString(),
        period_start: today,
        period_end: periodEnd,
        notes: notes || 'Primeira mensalidade',
        created_by: userId,
      });
      if (payError) throw payError;
      await recordClubIncome({
        estId,
        userId,
        subscriptionId: created.id,
        amountCents: plan.price_cents as number,
        occurredOn: today,
        description: `Clube: ${client.name} — ${plan.name}`,
        hasFinance: Boolean(membership.access.features.finance),
      });
    }
    revalidateClub();
    return 'assinante-criado';
  });
}

export async function renewSubscriptionAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId, userId, membership } = await requireOwnerAction({ feature: 'club' });
    const id = String(formData.get('id') ?? '');
    const notes = String(formData.get('notes') ?? '').trim().slice(0, 300);
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');

    const supabase = await createClient();
    const { data: sub } = await supabase
      .from('client_club_subscriptions')
      .select('id,status,current_period_start,current_period_end,price_cents,club_plan_id,clients(name),club_plans(name,cycle_months,benefit_type,credits_per_cycle,price_cents)')
      .eq('id', id)
      .eq('establishment_id', estId)
      .maybeSingle();
    if (!sub) throw new AppError('CLUBE_NAO_ENCONTRADO');
    if (sub.status === 'canceled') throw new AppError('TRANSICAO_INVALIDA');
    const plan = sub.club_plans as unknown as { name: string; cycle_months: number; benefit_type: string; credits_per_cycle: number | null; price_cents: number } | null;
    if (!plan) throw new AppError('NAO_ENCONTRADO');

    const today = await estToday(supabase, estId);
    const currentEnd = sub.current_period_end as string;
    // Renovação antecipada continua a partir do fim do ciclo atual; em atraso, começa hoje.
    const newStart = currentEnd >= today ? addDaysKey(currentEnd, 1) : today;
    const newEnd = addDaysKey(addMonthsKey(newStart, plan.cycle_months), -1);
    const amount = (sub.price_cents as number) ?? plan.price_cents;

    const { error: updError } = await supabase
      .from('client_club_subscriptions')
      .update({
        status: 'active',
        current_period_start: newStart,
        current_period_end: newEnd,
        credits_remaining: plan.benefit_type === 'credits' ? plan.credits_per_cycle : null,
      })
      .eq('id', id)
      .eq('establishment_id', estId);
    if (updError) throw updError;

    const { error: payError } = await supabase.from('club_subscription_payments').insert({
      establishment_id: estId,
      club_subscription_id: id,
      amount_cents: amount,
      paid_at: new Date().toISOString(),
      period_start: newStart,
      period_end: newEnd,
      notes: notes || 'Renovação de mensalidade',
      created_by: userId,
    });
    if (payError) throw payError;

    const clientName = (sub.clients as unknown as { name: string } | null)?.name ?? 'Cliente';
    await recordClubIncome({
      estId,
      userId,
      subscriptionId: id,
      amountCents: amount,
      occurredOn: today,
      description: `Clube: ${clientName} — renovação ${plan.name}`,
      hasFinance: Boolean(membership.access.features.finance),
    });
    revalidateClub();
    return 'assinatura-renovada';
  });
}

export async function cancelSubscriptionAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction({ feature: 'club' });
    const id = String(formData.get('id') ?? '');
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { data: updated, error } = await supabase
      .from('client_club_subscriptions')
      .update({ status: 'canceled', canceled_at: new Date().toISOString() })
      .eq('id', id)
      .eq('establishment_id', estId)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!updated) throw new AppError('CLUBE_NAO_ENCONTRADO');
    revalidateClub();
    return 'assinatura-cancelada';
  });
}
