import { appUrl } from './app-url';
import {
  bookingCanceledTemplate,
  bookingConfirmationTemplate,
  bookingRescheduledTemplate,
  historyCodeTemplate,
  type BookingEmailData,
} from './email-templates';
import { sendEmail } from './email';
import { formatBRL } from './format';
import { formatDateTimeFull } from './datetime';
import { createAdminClient } from './supabase/admin';

interface LoadedAppointment {
  id: string;
  service_name: string;
  price_cents: number;
  starts_at: string;
  covered_by_club: boolean;
  clients: { name: string; email: string | null } | null;
  professionals: { first_name: string; last_name: string } | null;
  establishments: {
    name: string;
    slug: string;
    timezone: string;
    address_street: string | null;
    address_number: string | null;
    address_neighborhood: string | null;
    address_city: string | null;
    address_state: string | null;
  } | null;
}

async function loadAppointment(appointmentId: string): Promise<LoadedAppointment | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from('appointments')
    .select(
      'id, service_name, price_cents, starts_at, covered_by_club, clients(name,email), professionals(first_name,last_name), establishments(name,slug,timezone,address_street,address_number,address_neighborhood,address_city,address_state)',
    )
    .eq('id', appointmentId)
    .maybeSingle();
  return (data as unknown as LoadedAppointment) ?? null;
}

function toEmailData(appt: LoadedAppointment, manageUrl: string): BookingEmailData {
  const est = appt.establishments!;
  const addressParts = [
    [est.address_street, est.address_number].filter(Boolean).join(', '),
    est.address_neighborhood,
    [est.address_city, est.address_state].filter(Boolean).join(' - '),
  ].filter(Boolean);
  return {
    establishmentName: est.name,
    clientName: appt.clients?.name ?? 'cliente',
    serviceName: appt.service_name,
    professionalName: `${appt.professionals?.first_name ?? ''} ${appt.professionals?.last_name ?? ''}`.trim(),
    startsAtLabel: formatDateTimeFull(appt.starts_at, est.timezone),
    priceLabel: formatBRL(appt.price_cents),
    coveredByClub: appt.covered_by_club,
    manageUrl,
    addressLine: addressParts.join(' · ') || undefined,
    estSlug: est.slug,
  };
}

/** Envia a confirmação de agendamento com o link pessoal de gestão. */
export async function notifyBookingConfirmed(appointmentId: string, manageToken: string, opts: { rescheduledFromLabel?: string } = {}): Promise<boolean> {
  const appt = await loadAppointment(appointmentId);
  if (!appt?.clients?.email || !appt.establishments) return false;
  const manageUrl = appUrl(`/agendamento/${manageToken}`);
  const data = toEmailData(appt, manageUrl);
  const content = opts.rescheduledFromLabel
    ? bookingRescheduledTemplate({ ...data, previousLabel: opts.rescheduledFromLabel })
    : bookingConfirmationTemplate(data);
  const result = await sendEmail({
    to: appt.clients.email,
    template: opts.rescheduledFromLabel ? 'booking_rescheduled' : 'booking_confirmation',
    content,
  });
  if (result.sent && !opts.rescheduledFromLabel) {
    const admin = createAdminClient();
    await admin.from('appointments').update({ confirmation_sent_at: new Date().toISOString() }).eq('id', appointmentId);
  }
  return result.sent;
}

export async function notifyBookingCanceled(
  appointmentId: string,
  canceledBy: 'client' | 'establishment' | 'professional' | 'system',
  manageToken?: string | null,
): Promise<boolean> {
  const appt = await loadAppointment(appointmentId);
  if (!appt?.clients?.email || !appt.establishments) return false;
  const manageUrl = manageToken ? appUrl(`/agendamento/${manageToken}`) : appUrl(`/e/${appt.establishments.slug}`);
  const result = await sendEmail({
    to: appt.clients.email,
    template: 'booking_canceled',
    content: bookingCanceledTemplate({ ...toEmailData(appt, manageUrl), canceledBy }),
  });
  return result.sent;
}

/** Avisa o cliente quando o estabelecimento remarca o horário pelo painel. */
export async function notifyBookingRescheduledByPanel(appointmentId: string, previousIso: string): Promise<boolean> {
  const appt = await loadAppointment(appointmentId);
  if (!appt?.clients?.email || !appt.establishments) return false;
  const est = appt.establishments;
  const result = await sendEmail({
    to: appt.clients.email,
    template: 'booking_rescheduled',
    content: bookingRescheduledTemplate({
      ...toEmailData(appt, appUrl(`/e/${est.slug}`)),
      previousLabel: formatDateTimeFull(previousIso, est.timezone),
    }),
  });
  return result.sent;
}

/** Localiza o e-mail do cliente de um agendamento (para avisos do painel). */
export async function getAppointmentClientEmail(appointmentId: string): Promise<{ email: string | null; name: string } | null> {
  const appt = await loadAppointment(appointmentId);
  if (!appt) return null;
  return { email: appt.clients?.email ?? null, name: appt.clients?.name ?? 'cliente' };
}

export async function sendHistoryCodeEmail(email: string, code: string): Promise<boolean> {
  const res = await sendEmail({
    to: email,
    template: 'history_code',
    content: historyCodeTemplate(code),
  });
  return res.sent;
}
