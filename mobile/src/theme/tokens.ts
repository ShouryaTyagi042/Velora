// Design tokens. Screens and components use these, never raw colours or sizes.

export const palette = {
  light: {
    bg: '#F6F6F8',
    surface: '#FFFFFF',
    surfaceAlt: '#ECECF0',
    text: '#111114',
    textMuted: '#6B6B76',
    border: '#D9D9E0',
    accent: '#5B4BFF',
    accentText: '#FFFFFF',
    danger: '#D93A3A',
    overlay: 'rgba(0,0,0,0.45)',
    progressTrack: 'rgba(0,0,0,0.12)',
    skeleton: '#E2E2E8',
    // Solid stand-ins for glass where it isn't available (Android, iOS < 26, Reduce Transparency).
    glassBarFallback: 'rgba(246,246,248,0.96)',
    glassControlFallback: 'rgba(255,255,255,0.92)',
  },
  dark: {
    bg: '#0B0B0E',
    surface: '#17171C',
    surfaceAlt: '#24242B',
    text: '#F4F4F6',
    textMuted: '#9A9AA6',
    border: '#2E2E36',
    accent: '#8A7DFF',
    accentText: '#0B0B0E',
    danger: '#FF6B6B',
    overlay: 'rgba(0,0,0,0.6)',
    progressTrack: 'rgba(255,255,255,0.18)',
    skeleton: '#202027',
    glassBarFallback: 'rgba(23,23,28,0.96)',
    glassControlFallback: 'rgba(36,36,43,0.92)',
  },
} as const;

export type Colors = { [K in keyof (typeof palette)['light']]: string };

/** 4-pt spacing scale. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 6, md: 10, lg: 16, pill: 999 } as const;

/** Five type roles. */
export const typography = {
  largeTitle: { fontSize: 32, lineHeight: 38, fontWeight: '700' },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 20, fontWeight: '400' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
} as const;

export type TypeRole = keyof typeof typography;

/** Minimum touch target (Apple HIG). */
export const hitTarget = 44;

/** Icon sizes. */
export const iconSize = { sm: 16, md: 22, lg: 28, xl: 40 } as const;

/** Motion durations (ms); 0 when Reduce Motion is on. */
export const motion = { fast: 150, normal: 250 } as const;

/** Brand colours outside light/dark: the app icon and splash. */
export const brand = { splash: '#0B0B0E', accent: '#8A7DFF' } as const;
