import { createAdminClient } from './supabase/admin';
import type { EmailContent } from './email-templates';

export type EmailTemplateName =
  | 'signup_code'
  | 'invite'
  | 'booking_code'
  | 'booking_confirmation'
  | 'booking_canceled'
  | 'booking_rescheduled'
  | 'history_code'
  | 'client_signup_code'
  | 'campaign'
  | 'billing';

/**
 * Modo desenvolvimento de e-mail: sem RESEND_API_KEY e fora de produção.
 * Nesse modo o e-mail é gravado em email_outbox e o código OTP pode ser
 * exibido na tela para testes locais. Em produção o código nunca é exibido.
 */
export function isEmailDevMode(): boolean {
  return !process.env.RESEND_API_KEY && process.env.NODE_ENV !== 'production';
}

export interface SendEmailInput {
  to: string;
  template: EmailTemplateName;
  content: EmailContent;
  replyTo?: string;
}

export interface SendEmailResult {
  sent: boolean;
  provider: 'resend' | 'console';
  dev: boolean;
  error?: string;
}

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM ?? 'EstiloFlow <nao-responda@estiloflow.local>';
  const devMode = isEmailDevMode();
  let provider: 'resend' | 'console' = 'console';
  let status: 'sent' | 'failed' | 'dev' = 'dev';
  let error: string | undefined;

  if (apiKey) {
    provider = 'resend';
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from,
          to: [input.to],
          subject: input.content.subject,
          html: input.content.html,
          text: input.content.text,
          ...(input.replyTo ? { reply_to: input.replyTo } : {}),
        }),
      });
      if (res.ok) {
        status = 'sent';
      } else {
        status = 'failed';
        error = `Resend ${res.status}: ${(await res.text()).slice(0, 500)}`;
      }
    } catch (e) {
      status = 'failed';
      error = e instanceof Error ? e.message : String(e);
    }
  } else if (!devMode) {
    status = 'failed';
    error = 'RESEND_API_KEY não configurada';
  }

  if (status === 'dev') {
    console.info(`[email:dev] para=${input.to} assunto=${input.content.subject} template=${input.template}`);
  } else if (status === 'failed') {
    console.error(`[email:failed] para=${input.to} template=${input.template} erro=${error}`);
  }

  try {
    const admin = createAdminClient();
    await admin.from('email_outbox').insert({
      to_email: input.to,
      subject: input.content.subject,
      html: input.content.html,
      text_content: input.content.text,
      template: input.template,
      status,
      provider,
      error: error ?? null,
    });
  } catch (e) {
    console.error('[email:outbox] falha ao registrar e-mail', e);
  }

  return { sent: status !== 'failed', provider, dev: devMode, error };
}

export function generateOtpCode(): string {
  // 6 dígitos criptograficamente aleatórios (000000–999999)
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0] % 1_000_000).padStart(6, '0');
}

export async function hashOtp(code: string): Promise<string> {
  const data = new TextEncoder().encode(`estiloflow-otp:${code}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
