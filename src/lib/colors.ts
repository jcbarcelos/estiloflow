export const DEFAULT_THEME = {
  primary: '#5B2A4E',
  secondary: '#C98B6B',
  background: '#FAF7F2',
};

export const THEME_PRESETS = [
  { name: 'Ameixa & Cobre', primary: '#5B2A4E', secondary: '#C98B6B', background: '#FAF7F2' },
  { name: 'Esmeralda', primary: '#1F5F4A', secondary: '#C9A45C', background: '#F6F5EF' },
  { name: 'Terracota', primary: '#9C3D2E', secondary: '#E0A370', background: '#FBF5EF' },
  { name: 'Azul Noite', primary: '#1E3A5F', secondary: '#C9A45C', background: '#F4F6F9' },
  { name: 'Rosé', primary: '#8A3B5C', secondary: '#D9A7A0', background: '#FBF6F5' },
  { name: 'Preto & Ouro', primary: '#1B1A1F', secondary: '#C9A227', background: '#FAF8F3' },
  { name: 'Lavanda', primary: '#5B4B8A', secondary: '#B69BD6', background: '#F8F6FB' },
] as const;

export function hexToRgb(hex: string): [number, number, number] {
  const clean = /^#[0-9A-Fa-f]{6}$/.test(hex) ? hex.slice(1) : '5B2A4E';
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Retorna branco ou tinta escura conforme o contraste sobre a cor informada. */
export function readableTextOn(hex: string): string {
  return relativeLuminance(hex) > 0.45 ? '#1B1A1F' : '#FFFFFF';
}

export function isLight(hex: string): boolean {
  return relativeLuminance(hex) > 0.78;
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
