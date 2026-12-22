import type { CSSProperties } from 'react';
import { DEFAULT_THEME, readableTextOn } from './colors';

export interface ThemeSource {
  primary_color?: string | null;
  secondary_color?: string | null;
  background_color?: string | null;
}

/** Variáveis CSS para o tema white-label do estabelecimento. */
export function tenantThemeStyle(est?: ThemeSource | null): CSSProperties {
  const primary = est?.primary_color ?? DEFAULT_THEME.primary;
  const secondary = est?.secondary_color ?? DEFAULT_THEME.secondary;
  const background = est?.background_color ?? DEFAULT_THEME.background;
  return {
    '--t-primary': primary,
    '--t-on-primary': readableTextOn(primary),
    '--t-secondary': secondary,
    '--t-on-secondary': readableTextOn(secondary),
    '--t-bg': background,
    '--t-primary-soft': `color-mix(in srgb, ${primary} 10%, white)`,
  } as CSSProperties;
}
