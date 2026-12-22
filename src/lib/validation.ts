export function onlyDigits(value: string | null | undefined): string {
  return (value ?? '').replace(/\D+/g, '');
}

export function cleanDocument(value: string | null | undefined): string {
  return (value ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
}

function cpfCheckDigit(base: string, weights: number[]): number {
  const sum = weights.reduce((acc, w, i) => acc + Number(base[i]) * w, 0);
  const rest = (sum * 10) % 11;
  return rest === 10 ? 0 : rest;
}

export function isValidCPF(value: string | null | undefined): boolean {
  const cpf = cleanDocument(value);
  if (!/^\d{11}$/.test(cpf)) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false;
  const d1 = cpfCheckDigit(cpf, [10, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = cpfCheckDigit(cpf, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d1 === Number(cpf[9]) && d2 === Number(cpf[10]);
}

function cnpjCharValue(ch: string): number {
  const code = ch.charCodeAt(0);
  return code - 48; // '0' => 0 ... '9' => 9; 'A' => 17 ... (regra alfanumérica)
}

function cnpjCheckDigit(base: string, weights: number[]): number {
  const sum = weights.reduce((acc, w, i) => acc + cnpjCharValue(base[i]) * w, 0);
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

/**
 * Valida CNPJ numérico tradicional e também o CNPJ alfanumérico
 * (12 posições alfanuméricas + 2 dígitos verificadores numéricos).
 */
export function isValidCNPJ(value: string | null | undefined): boolean {
  const cnpj = cleanDocument(value);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(cnpj)) return false;
  if (/^(\d)\1{13}$/.test(cnpj)) return false;
  if (/^[A-Z]/.test(cnpj.slice(0, 12)) && /^0+$/.test(cnpj.slice(0, 12))) return false;
  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const d1 = cnpjCheckDigit(cnpj, w1);
  const d2 = cnpjCheckDigit(cnpj, w2);
  return d1 === Number(cnpj[12]) && d2 === Number(cnpj[13]);
}

export type DocumentType = 'cpf' | 'cnpj';

export function validateDocument(value: string | null | undefined): { valid: boolean; type: DocumentType | null; digits: string } {
  const doc = cleanDocument(value);
  if (isValidCPF(doc)) return { valid: true, type: 'cpf', digits: doc };
  if (isValidCNPJ(doc)) return { valid: true, type: 'cnpj', digits: doc };
  return { valid: false, type: null, digits: doc };
}

export function formatDocument(value: string | null | undefined, type?: DocumentType | null): string {
  const doc = cleanDocument(value);
  if (type === 'cpf' || (type == null && doc.length === 11)) {
    return doc.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  }
  if (type === 'cnpj' || (type == null && doc.length === 14)) {
    return doc.replace(/^(.{2})(.{3})(.{3})(.{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  }
  return doc;
}

export function normalizeEmail(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

export function isValidEmail(value: string | null | undefined): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(value));
}

export function normalizePhone(value: string | null | undefined): string {
  const digits = onlyDigits(value);
  if (digits.length > 11 && digits.startsWith('55')) return digits.slice(2);
  return digits;
}

export function isValidPhone(value: string | null | undefined): boolean {
  const phone = normalizePhone(value);
  return (phone.length === 10 || phone.length === 11) && !/^(\d)\1+$/.test(phone);
}

export function formatPhone(value: string | null | undefined): string {
  const phone = normalizePhone(value);
  if (phone.length === 11) return phone.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
  if (phone.length === 10) return phone.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3');
  return phone;
}

export function isUuid(value: string | null | undefined): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value ?? '');
}

export function isValidHexColor(value: string | null | undefined): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test((value ?? '').trim());
}

export function isValidTime(value: string | null | undefined): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test((value ?? '').trim());
}

export function isValidDateKey(value: string | null | undefined): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function slugify(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'estabelecimento';
}

export function parseBRLToCents(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value * 100);
  const raw = String(value ?? '').trim().replace(/[^\d.,-]/g, '');
  if (!raw || raw === '-') return null;
  let normalized: string;
  if (raw.includes(',')) {
    normalized = raw.replace(/\./g, '').replace(',', '.');
  } else {
    const parts = raw.split('.');
    normalized = parts.length > 2 ? parts.join('') : raw;
  }
  const n = Number(normalized);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

export function parseIntSafe(value: unknown, fallback = 0): number {
  const n = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) ? n : fallback;
}

export function parseNumberSafe(value: unknown, fallback = 0): number {
  const raw = String(value ?? '').trim().replace(',', '.');
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export function isStrongEnoughPassword(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.length >= 8;
}
