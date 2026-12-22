import { APP_NAME } from './constants';
import { appUrl } from './app-url';

export function escapeHtml(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function layout(opts: { title: string; preview?: string; body: string }): string {
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(opts.title)}</title></head>
<body style="margin:0;padding:0;background:#FAF7F2;font-family:Arial,Helvetica,sans-serif;color:#1B1A1F;">
<span style="display:none;font-size:1px;color:#FAF7F2;max-height:0;overflow:hidden;">${escapeHtml(opts.preview ?? '')}</span>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FAF7F2;padding:28px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#FFFFFF;border-radius:18px;overflow:hidden;border:1px solid #E6DCCE;">
<tr><td style="background:#5B2A4E;padding:22px 28px;color:#FFFFFF;font-size:20px;font-weight:bold;letter-spacing:0.3px;">${APP_NAME}</td></tr>
<tr><td style="padding:30px 28px;font-size:15px;line-height:1.6;">${opts.body}</td></tr>
<tr><td style="padding:18px 28px;background:#FAF7F2;border-top:1px solid #E6DCCE;font-size:12px;color:#736E7D;line-height:1.5;">
${APP_NAME} — gestão para barbearias, salões e manicures.<br>Esta mensagem foi enviada automaticamente; não responda a este e-mail.
</td></tr></table></td></tr></table></body></html>`;
}

function button(href: string, label: string, color = '#5B2A4E'): string {
  return `<p style="margin:24px 0;"><a href="${escapeHtml(href)}" style="display:inline-block;background:${color};color:#FFFFFF;text-decoration:none;font-weight:bold;padding:13px 22px;border-radius:10px;">${escapeHtml(label)}</a></p>`;
}

function codeBlock(code: string): string {
  return `<div style="margin:22px 0;padding:18px;background:#FAF7F2;border:1px dashed #C98B6B;border-radius:12px;text-align:center;">
<div style="font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#736E7D;">Seu código</div>
<div style="font-size:34px;letter-spacing:8px;font-weight:bold;color:#5B2A4E;margin-top:6px;">${escapeHtml(code)}</div></div>`;
}

function toText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

function make(subject: string, title: string, body: string, preview = ''): EmailContent {
  const html = layout({ title, preview, body });
  return { subject, html, text: toText(html) };
}

export function signupCodeTemplate(name: string, code: string): EmailContent {
  return make(
    `${code} é seu código de verificação — ${APP_NAME}`,
    'Confirme seu e-mail',
    `<p>Olá, ${escapeHtml(name)}!</p>
<p>Use o código abaixo para confirmar seu e-mail e concluir o cadastro do seu estabelecimento no ${APP_NAME}:</p>
${codeBlock(code)}
<p>O código expira em <strong>15 minutos</strong>. Se você não solicitou este cadastro, ignore esta mensagem.</p>`,
    `Seu código de verificação é ${code}`,
  );
}

export function inviteTemplate(opts: { establishmentName: string; professionalName: string; email: string; url: string }): EmailContent {
  return make(
    `Você foi convidado para a equipe de ${opts.establishmentName}`,
    'Convite para a equipe',
    `<p>Olá, ${escapeHtml(opts.professionalName)}!</p>
<p><strong>${escapeHtml(opts.establishmentName)}</strong> convidou você para fazer parte da equipe pelo ${APP_NAME}.</p>
<p>No seu modo profissional você poderá editar seus dados, ver a fila de espera, consultar e editar sua agenda e criar agendamentos para clientes.</p>
${button(opts.url, 'Aceitar convite e criar minha senha')}
<p>O link expira em <strong>7 dias</strong> e foi enviado para <strong>${escapeHtml(opts.email)}</strong>.</p>`,
    'Aceite o convite para acessar sua agenda profissional.',
  );
}

export interface BookingEmailData {
  establishmentName: string;
  clientName: string;
  serviceName: string;
  professionalName: string;
  startsAtLabel: string;
  priceLabel: string;
  coveredByClub?: boolean;
  manageUrl: string;
  addressLine?: string;
  estSlug?: string;
}

export function bookingConfirmationTemplate(data: BookingEmailData): EmailContent {
  return make(
    `Agendamento recebido: ${data.serviceName} — ${data.establishmentName}`,
    'Agendamento recebido',
    `<p>Olá, ${escapeHtml(data.clientName)}!</p>
<p>Seu agendamento em <strong>${escapeHtml(data.establishmentName)}</strong> foi registrado:</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FAF7F2;border-radius:12px;padding:16px;margin:18px 0;">
<tr><td style="padding:4px 0;color:#736E7D;">Serviço</td><td style="padding:4px 0;font-weight:bold;text-align:right;">${escapeHtml(data.serviceName)}</td></tr>
<tr><td style="padding:4px 0;color:#736E7D;">Profissional</td><td style="padding:4px 0;font-weight:bold;text-align:right;">${escapeHtml(data.professionalName)}</td></tr>
<tr><td style="padding:4px 0;color:#736E7D;">Data e hora</td><td style="padding:4px 0;font-weight:bold;text-align:right;">${escapeHtml(data.startsAtLabel)}</td></tr>
<tr><td style="padding:4px 0;color:#736E7D;">Valor</td><td style="padding:4px 0;font-weight:bold;text-align:right;">${data.coveredByClub ? 'Incluído no clube' : escapeHtml(data.priceLabel)}</td></tr>
</table>
${data.addressLine ? `<p style="color:#736E7D;font-size:13px;">${escapeHtml(data.addressLine)}</p>` : ''}
<p><strong>Confirme sua presença</strong> ou, se precisar, remarque ou cancele pelo botão abaixo:</p>
${button(data.manageUrl, 'Confirmar presença / gerenciar agendamento')}
<p>Guarde este e-mail: o link é pessoal e dá acesso ao seu agendamento mesmo sem cadastro.</p>`,
    `Seu horário: ${data.startsAtLabel} com ${data.professionalName}.`,
  );
}

export function bookingCanceledTemplate(data: BookingEmailData & { canceledBy: 'client' | 'establishment' | 'professional' | 'system' }): EmailContent {
  const by = data.canceledBy === 'client' ? 'por você' : `pelo estabelecimento`;
  return make(
    `Agendamento cancelado — ${data.establishmentName}`,
    'Agendamento cancelado',
    `<p>Olá, ${escapeHtml(data.clientName)}!</p>
<p>O agendamento de <strong>${escapeHtml(data.serviceName)}</strong> em <strong>${escapeHtml(data.establishmentName)}</strong>, marcado para <strong>${escapeHtml(data.startsAtLabel)}</strong>, foi cancelado ${by}.</p>
<p>Se quiser escolher outro horário, acesse a página do estabelecimento:</p>
${button(appUrl(data.estSlug ? `/e/${data.estSlug}` : '/'), 'Ver estabelecimento')}`,
    'Seu agendamento foi cancelado.',
  );
}

export function bookingRescheduledTemplate(data: BookingEmailData & { previousLabel: string }): EmailContent {
  return make(
    `Agendamento remarcado — ${data.establishmentName}`,
    'Agendamento remarcado',
    `<p>Olá, ${escapeHtml(data.clientName)}!</p>
<p>Seu agendamento de <strong>${escapeHtml(data.serviceName)}</strong> em <strong>${escapeHtml(data.establishmentName)}</strong> foi remarcado.</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FAF7F2;border-radius:12px;padding:16px;margin:18px 0;">
<tr><td style="padding:4px 0;color:#736E7D;">Antes</td><td style="padding:4px 0;text-align:right;text-decoration:line-through;">${escapeHtml(data.previousLabel)}</td></tr>
<tr><td style="padding:4px 0;color:#736E7D;">Agora</td><td style="padding:4px 0;font-weight:bold;text-align:right;">${escapeHtml(data.startsAtLabel)}</td></tr>
<tr><td style="padding:4px 0;color:#736E7D;">Profissional</td><td style="padding:4px 0;text-align:right;">${escapeHtml(data.professionalName)}</td></tr>
</table>
${button(data.manageUrl, 'Confirmar presença / gerenciar agendamento')}`,
    `Novo horário: ${data.startsAtLabel}.`,
  );
}

export function bookingCodeTemplate(establishmentName: string, code: string): EmailContent {
  return make(
    `${code} é seu código para confirmar o agendamento`,
    'Confirme seu e-mail',
    `<p>Olá!</p>
<p>Use o código abaixo para confirmar seu e-mail e concluir o agendamento em <strong>${escapeHtml(establishmentName)}</strong>:</p>
${codeBlock(code)}
<p>O código expira em <strong>15 minutos</strong>. Se você não solicitou este agendamento, ignore esta mensagem.</p>`,
    `Seu código é ${code}`,
  );
}

export function historyCodeTemplate(code: string): EmailContent {
  return make(
    `${code} é seu código para ver seus agendamentos`,
    'Consultar agendamentos',
    `<p>Use o código abaixo para acessar seu histórico de agendamentos:</p>
${codeBlock(code)}
<p>O código expira em <strong>15 minutos</strong>. Se você não solicitou, ignore esta mensagem.</p>`,
    `Seu código é ${code}`,
  );
}

export function clientSignupCodeTemplate(name: string, code: string): EmailContent {
  return make(
    `${code} é seu código de cadastro — ${APP_NAME}`,
    'Confirme seu e-mail',
    `<p>Olá, ${escapeHtml(name)}!</p>
<p>Confirme seu e-mail para criar sua conta de cliente no ${APP_NAME}:</p>
${codeBlock(code)}
<p>O código expira em <strong>15 minutos</strong>.</p>`,
    `Seu código é ${code}`,
  );
}

export function campaignTemplate(opts: {
  establishmentName: string;
  clientName: string;
  body: string;
  promoCode?: string | null;
  unsubscribeUrl?: string;
}): EmailContent {
  const paragraphs = opts.body
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
  return make(
    `${opts.establishmentName} tem uma novidade para você`,
    opts.establishmentName,
    `<p>Olá, ${escapeHtml(opts.clientName)}!</p>
${paragraphs}
${opts.promoCode ? `<div style="margin:22px 0;padding:16px;border:1px dashed #C98B6B;border-radius:12px;text-align:center;background:#FAF7F2;">
<div style="font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#736E7D;">Cupom</div>
<div style="font-size:24px;font-weight:bold;letter-spacing:3px;color:#5B2A4E;margin-top:4px;">${escapeHtml(opts.promoCode)}</div></div>` : ''}
${opts.unsubscribeUrl ? `<p style="font-size:12px;color:#736E7D;margin-top:26px;">Não quer mais receber promoções? <a href="${escapeHtml(opts.unsubscribeUrl)}" style="color:#5B2A4E;">Clique aqui para deixar de receber</a>.</p>` : ''}`,
    `${opts.establishmentName}: novidades e promoções para você.`,
  );
}

export function billingReminderTemplate(opts: { establishmentName: string; planName: string; amountLabel: string; dueDateLabel: string; payUrl: string; blocked?: boolean }): EmailContent {
  return make(
    opts.blocked
      ? `Seu acesso ao ${APP_NAME} foi bloqueado por falta de pagamento`
      : `Fatura do plano ${opts.planName} disponível — ${opts.establishmentName}`,
    'Assinatura',
    `<p>Olá!</p>
<p>A assinatura do plano <strong>${escapeHtml(opts.planName)}</strong> de <strong>${escapeHtml(opts.establishmentName)}</strong> ${opts.blocked ? 'está bloqueada por falta de pagamento.' : `tem uma fatura de <strong>${escapeHtml(opts.amountLabel)}</strong> com vencimento em <strong>${escapeHtml(opts.dueDateLabel)}</strong>.`}</p>
<p>Para manter sua agenda online e todos os recursos ativos, regularize o pagamento:</p>
${button(opts.payUrl, 'Pagar fatura')}
<p>Após o vencimento, você ainda tem ${2} dias de tolerância antes do bloqueio do acesso.</p>`,
    'Regularize sua assinatura para manter o acesso ativo.',
  );
}
