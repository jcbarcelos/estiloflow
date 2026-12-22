export type FeatureKey = 'finance' | 'inventory' | 'club' | 'crm';
export type MemberRole = 'owner' | 'professional';

export interface AccessState {
  phase: 'trialing' | 'active' | 'grace' | 'blocked' | 'canceled' | 'not_found';
  allowed: boolean;
  on_trial?: boolean;
  trial_granted?: boolean;
  trial_ends_at?: string | null;
  current_period_end?: string | null;
  ends_at?: string | null;
  grace_until?: string | null;
  grace_days: number;
  server_now?: string;
  plan_slug: string;
  plan_name: string;
  price_cents: number;
  features: Partial<Record<FeatureKey, boolean>>;
  trial_days?: number;
  status?: string;
}

export interface EstablishmentSummary {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  primary_color: string;
  secondary_color: string;
  timezone: string;
  is_published: boolean;
  onboarding_completed_at: string | null;
}

export interface MembershipContext {
  establishment_id: string;
  role: MemberRole;
  professional_id: string | null;
  establishment: EstablishmentSummary;
  access: AccessState;
}

export interface MyContext {
  user_id: string | null;
  email: string | null;
  platform_admin: boolean;
  memberships: MembershipContext[];
}

export interface Plan {
  id: string;
  slug: string;
  name: string;
  description: string;
  price_cents: number;
  trial_days: number;
  grace_days: number;
  features: Partial<Record<FeatureKey, boolean>>;
  is_active: boolean;
  sort_order: number;
}

export interface PublicEstablishment {
  id: string;
  name: string;
  slug: string;
  description: string;
  logo_url: string | null;
  cover_url: string | null;
  primary_color: string;
  secondary_color: string;
  background_color: string;
  timezone: string;
  phone: string;
  whatsapp: string | null;
  email: string;
  instagram: string | null;
  facebook: string | null;
  website: string | null;
  address: {
    street: string | null;
    number: string | null;
    complement: string | null;
    neighborhood: string | null;
    city: string | null;
    state: string | null;
    zip: string | null;
  };
  map_url: string | null;
  payment_methods: { id: string; name: string }[];
  services: PublicService[];
  professionals: PublicProfessional[];
  business_hours: { weekday: number; opens_at: string; closes_at: string }[];
  upcoming_holidays: { date: string; name: string }[];
  booking_rules: {
    min_notice_minutes: number;
    cancel_window_minutes: number;
    max_advance_days: number;
    slot_interval_minutes: number;
  };
}

export interface PublicService {
  id: string;
  name: string;
  description: string;
  duration_minutes: number;
  price_cents: number;
  professional_ids: string[];
}

export interface PublicProfessional {
  id: string;
  first_name: string;
  last_name: string;
  bio: string;
  photo_url: string | null;
  color: string;
  service_ids: string[];
}

export interface Slot {
  professional_id: string;
  starts_at: string;
  ends_at: string;
}

export interface BookingView {
  id: string;
  status: 'scheduled' | 'completed' | 'canceled' | 'no_show';
  starts_at: string;
  ends_at: string;
  service_id: string;
  professional_id: string;
  service_name: string;
  duration_minutes: number;
  price_cents: number;
  covered_by_club: boolean;
  professional_name: string;
  client_name: string;
  client_confirmed_at: string | null;
  notes: string;
  reschedule_count: number;
  created_at: string;
  canceled_at: string | null;
  canceled_by: string | null;
  establishment: {
    id: string;
    name: string;
    slug: string;
    logo_url: string | null;
    primary_color: string;
    secondary_color: string;
    background_color: string;
    timezone: string;
    phone: string;
    whatsapp: string | null;
    address_street: string | null;
    address_number: string | null;
    address_neighborhood: string | null;
    address_city: string | null;
    address_state: string | null;
    cancel_window_minutes: number;
    min_notice_minutes: number;
    max_advance_days: number;
  };
}

export interface MyBooking {
  id: string;
  status: 'scheduled' | 'completed' | 'canceled' | 'no_show';
  starts_at: string;
  ends_at: string;
  service_id: string;
  professional_id: string;
  service_name: string;
  duration_minutes: number;
  price_cents: number;
  covered_by_club: boolean;
  professional_name: string;
  client_confirmed_at: string | null;
  canceled_at: string | null;
  reschedule_count?: number;
  establishment: {
    id: string;
    name: string;
    slug: string;
    logo_url: string | null;
    primary_color: string;
    secondary_color: string;
    background_color: string;
    timezone: string;
    phone: string;
    whatsapp: string | null;
    cancel_window_minutes: number;
    min_notice_minutes: number;
    max_advance_days: number;
    slot_interval_minutes?: number;
  };
}

export interface ProfessionalRow {
  id: string;
  establishment_id: string;
  user_id: string | null;
  first_name: string;
  last_name: string;
  email: string;
  whatsapp: string | null;
  bio: string;
  photo_url: string | null;
  color: string;
  active: boolean;
  sort_order: number;
}

export interface ServiceRow {
  id: string;
  establishment_id: string;
  name: string;
  description: string;
  duration_minutes: number;
  price_cents: number;
  active: boolean;
  sort_order: number;
}

export interface AppointmentRow {
  id: string;
  establishment_id: string;
  professional_id: string;
  service_id: string;
  client_id: string;
  service_name: string;
  duration_minutes: number;
  price_cents: number;
  starts_at: string;
  ends_at: string;
  status: 'scheduled' | 'completed' | 'canceled' | 'no_show';
  source: 'public' | 'panel' | 'professional' | 'walkin';
  notes: string;
  client_confirmed_at: string | null;
  covered_by_club: boolean;
  reschedule_count: number;
  created_at: string;
  clients?: { name: string; phone: string | null; email: string | null } | null;
  professionals?: { first_name: string; last_name: string } | null;
}

export type ActionState = {
  ok: boolean;
  message?: string;
  code?: string;
  needsCode?: boolean;
  verifyId?: string;
  devCode?: string;
  redirectTo?: string;
} | null;
