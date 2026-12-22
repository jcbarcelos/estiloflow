export function formatBRL(cents: number | null | undefined): string {
  const value = (cents ?? 0) / 100;
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

/** Valor para inputs de moeda: 4990 => "49,90". */
export function centsToInput(cents: number | null | undefined): string {
  return ((cents ?? 0) / 100).toFixed(2).replace('.', ',');
}

export function formatPercent(value: number, digits = 0): string {
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: digits }).format(value)}%`;
}

export function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: digits }).format(value);
}

export function formatStock(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }).format(n);
}

export function firstName(fullName: string | null | undefined): string {
  return (fullName ?? '').trim().split(/\s+/)[0] ?? '';
}

export function fullName(first: string, last?: string | null): string {
  return `${first} ${last ?? ''}`.trim();
}

export function initials(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function maskPhoneInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function sourceLabel(source: string): string {
  switch (source) {
    case 'public':
      return 'Site';
    case 'panel':
      return 'Painel';
    case 'professional':
      return 'Profissional';
    case 'walkin':
      return 'Ordem de chegada';
    default:
      return source;
  }
}

export function appointmentStatusLabel(status: string): string {
  switch (status) {
    case 'scheduled':
      return 'Agendado';
    case 'completed':
      return 'Concluído';
    case 'canceled':
      return 'Cancelado';
    case 'no_show':
      return 'Não compareceu';
    default:
      return status;
  }
}
