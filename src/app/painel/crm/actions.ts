'use server';

import { revalidatePath } from 'next/cache';
import { runFormAction } from '@/lib/actions';
import { resolveSegment, unsubscribeUrl, type CampaignSegment } from '@/lib/campaigns';
import { campaignTemplate } from '@/lib/email-templates';
import { sendEmail } from '@/lib/email';
import { AppError } from '@/lib/errors';
import { requireOwnerAction } from '@/lib/guards';
import { createClient } from '@/lib/supabase/server';
import { isUuid, parseIntSafe } from '@/lib/validation';

const BASE = '/painel/crm';
const SEGMENTS: CampaignSegment[] = ['inactive', 'birthday', 'all'];
const MAX_RECIPIENTS = 200;

function revalidateCrm() {
  revalidatePath(BASE);
  revalidatePath('/painel/clientes');
}

export async function createCampaignAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId, userId } = await requireOwnerAction({ feature: 'crm' });
    const name = String(formData.get('name') ?? '').trim();
    const subject = String(formData.get('subject') ?? '').trim();
    const body = String(formData.get('body') ?? '').trim();
    const segment = String(formData.get('segment') ?? '') as CampaignSegment;
    const segmentDays = parseIntSafe(formData.get('segment_days'), 60);
    const promoCode = String(formData.get('promo_code') ?? '').trim();

    if (name.length < 2 || name.length > 120) throw new AppError('NOME_INVALIDO');
    if (subject.length < 3 || subject.length > 160) throw new AppError('DADOS_INVALIDOS');
    if (body.length < 10 || body.length > 5000) throw new AppError('DADOS_INVALIDOS');
    if (!SEGMENTS.includes(segment)) throw new AppError('DADOS_INVALIDOS');
    if (segmentDays < 1 || segmentDays > 3650) throw new AppError('DADOS_INVALIDOS');

    const supabase = await createClient();
    const { error } = await supabase.from('crm_campaigns').insert({
      establishment_id: estId,
      name,
      subject,
      body,
      segment,
      segment_days: segmentDays,
      promo_code: promoCode ? promoCode.slice(0, 40) : null,
      status: 'draft',
      created_by: userId,
    });
    if (error) throw error;
    revalidateCrm();
    return 'campanha-criada';
  });
}

export async function deleteCampaignAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction({ feature: 'crm' });
    const id = String(formData.get('id') ?? '');
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');
    const supabase = await createClient();
    const { data: campaign } = await supabase.from('crm_campaigns').select('status').eq('id', id).eq('establishment_id', estId).maybeSingle();
    if (!campaign) throw new AppError('NAO_ENCONTRADO');
    if (campaign.status === 'sent') throw new AppError('OPERACAO_NAO_PERMITIDA');
    const { error } = await supabase.from('crm_campaigns').delete().eq('id', id).eq('establishment_id', estId);
    if (error) throw error;
    revalidateCrm();
    return 'campanha-removida';
  });
}

export async function sendCampaignAction(formData: FormData): Promise<void> {
  await runFormAction(BASE, async () => {
    const { estId } = await requireOwnerAction({ feature: 'crm' });
    const id = String(formData.get('id') ?? '');
    if (!isUuid(id)) throw new AppError('DADOS_INVALIDOS');

    const supabase = await createClient();
    const [{ data: campaign }, { data: est }] = await Promise.all([
      supabase
        .from('crm_campaigns')
        .select('id,name,subject,body,segment,segment_days,promo_code,status')
        .eq('id', id)
        .eq('establishment_id', estId)
        .maybeSingle(),
      supabase.from('establishments').select('name,timezone').eq('id', estId).single(),
    ]);
    if (!campaign) throw new AppError('NAO_ENCONTRADO');
    if (campaign.status === 'sent') throw new AppError('OPERACAO_NAO_PERMITIDA');
    if (!est) throw new AppError('NAO_ENCONTRADO');

    const recipients = await resolveSegment(
      estId,
      campaign.segment as CampaignSegment,
      campaign.segment_days as number,
      (est.timezone as string) || 'America/Sao_Paulo',
    );
    if (recipients.length === 0) throw new AppError('CAMPANHA_SEM_DESTINATARIOS');
    const limited = recipients.slice(0, MAX_RECIPIENTS);

    // Limpa tentativas anteriores (reenvio após falha) antes de registrar as novas.
    await supabase.from('crm_campaign_recipients').delete().eq('campaign_id', id).eq('establishment_id', estId);

    let sent = 0;
    let failed = 0;
    for (const client of limited) {
      const mail = await sendEmail({
        to: client.email,
        template: 'campaign',
        content: campaignTemplate({
          establishmentName: est.name as string,
          clientName: client.name.split(/\s+/)[0] || client.name,
          body: campaign.body as string,
          promoCode: (campaign.promo_code as string | null) ?? null,
          unsubscribeUrl: unsubscribeUrl(client.id),
        }),
        replyTo: undefined,
      });
      const ok = mail.sent;
      if (ok) sent += 1;
      else failed += 1;
      await supabase.from('crm_campaign_recipients').insert({
        campaign_id: id,
        establishment_id: estId,
        client_id: client.id,
        email: client.email,
        status: ok ? 'sent' : 'failed',
        error: mail.error ?? null,
      });
    }

    const { error } = await supabase
      .from('crm_campaigns')
      .update({
        status: sent > 0 ? 'sent' : 'failed',
        recipients_count: limited.length,
        sent_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('establishment_id', estId);
    if (error) throw error;
    if (sent === 0) throw new AppError('EMAIL_ENVIO_FALHOU');
    revalidateCrm();
    return 'campanha-enviada';
  });
}
