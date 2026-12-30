// Design tokens. Screens and components use these, never raw colours or sizes.

export const palette = {
  light: {
    bg: '#F7F7F8',
    raised: '#FFFFFF',
    surface: '#FFFFFF',
    surfaceAlt: '#E9E9ED',
    text: '#17181C',
    textMuted: '#5C5F69',
    textFaint: '#6F727C',
    border: '#DCDDE2',
    /** The one thing to do on a screen. Ink on paper, never the accent. */
    primary: '#17181C',
    primaryText: '#FFFFFF',
    /** Progress, the current choice, links. Nothing else. */
    accent: '#4A55B8',
    accentText: '#FFFFFF',
    danger: '#C23B3B',
    dangerText: '#FFFFFF',
    overlay: 'rgba(0,0,0,0.45)',
    progressTrack: 'rgba(0,0,0,0.12)',
    skeleton: '#E4E4E9',
    // Solid stand-ins for glass where it isn't available (Android, iOS < 26, Reduce Transparency).
    glassBarFallback: 'rgba(247,247,248,0.96)',
    glassControlFallback: 'rgba(255,255,255,0.92)',
  },
  dark: {
    bg: '#101114',
    raised: '#15171B',
    surface: '#1B1D23',
    surfaceAlt: '#25282F',
    text: '#F3F3F5',
    textMuted: '#A0A2AA',
    textFaint: '#82858F',
    border: '#2A2D34',
    primary: '#F3F3F5',
    primaryText: '#101114',
    accent: '#AEB6F7',
    accentText: '#101114',
    danger: '#F07C7C',
    dangerText: '#101114',
    overlay: 'rgba(8,9,11,0.6)',
    progressTrack: 'rgba(255,255,255,0.28)',
    skeleton: '#1F2127',
    glassBarFallback: 'rgba(21,23,27,0.96)',
    glassControlFallback: 'rgba(37,40,47,0.92)',
  },
} as const;

export type Colors = { [K in keyof (typeof palette)['light']]: string };

/** 4-pt spacing scale. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

/** sm: stills, covers, badges. md: portraits, buttons, fields. lg: sheets. pill: round controls. */
export const radius = { sm: 5, md: 8, lg: 16, pill: 999 } as const;

/** Instrument Sans, bundled in assets/fonts. One family per weight: Android can't pick by fontWeight. */
export const font = {
  regular: 'InstrumentSans-Regular',
  medium: 'InstrumentSans-Medium',
  semibold: 'InstrumentSans-SemiBold',
} as const;

/** Weight marks hierarchy: semibold for headings and buttons, medium for names, regular for the rest. */
export const typography = {
  /** Page titles and an actor's name on their page. */
  display: { fontFamily: font.semibold, fontSize: 32, lineHeight: 37, letterSpacing: -0.8 },
  /** A film's or comic's title on its own page. */
  title: { fontFamily: font.semibold, fontSize: 24, lineHeight: 29, letterSpacing: -0.5 },
  /** Section headings. */
  section: { fontFamily: font.semibold, fontSize: 19, lineHeight: 24, letterSpacing: -0.3 },
  /** Buttons, dialog titles. */
  headline: { fontFamily: font.semibold, fontSize: 16, lineHeight: 21, letterSpacing: -0.1 },
  /** Titles and names under pictures; labels of settings. */
  label: { fontFamily: font.medium, fontSize: 15, lineHeight: 20 },
  /** Sentences. */
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 22 },
  /** Facts about a thing: pages, time left, size. */
  meta: { fontFamily: font.regular, fontSize: 13, lineHeight: 17 },
  /** Badges and times on pictures. */
  caption: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
} as const;

export type TypeRole = keyof typeof typography;

/** Minimum touch target (Apple HIG). */
export const hitTarget = 44;

/** Text over a picture: a scrim that fades out, never a solid strip. Always dark. */
export const scrim = {
  up: 'linear-gradient(to top, rgba(0,0,0,0.85), rgba(0,0,0,0))',
  down: 'linear-gradient(to bottom, rgba(0,0,0,0.75), rgba(0,0,0,0))',
  badge: 'rgba(8,9,11,0.72)',
  /** Over the whole picture while controls show, so white icons read on a white scene. */
  veil: 'rgba(0,0,0,0.3)',
} as const;

/** A picture that fades into the page below it. `solid`: how much of it (%) is page already, for more than a line of text. */
export const fadeInto = (bg: string, solid = 0) => `linear-gradient(to top, ${bg} ${solid}%, ${bg}00)`;

/** Widest a reading column (forms, settings) and a detail page get on a large screen. */
export const maxWidth = { form: 440, page: 1120, list: 640 } as const;

/** Icon sizes. */
export const iconSize = { sm: 16, md: 22, lg: 28, xl: 40 } as const;

/** Motion durations (ms); 0 when Reduce Motion is on. */
export const motion = { fast: 150, normal: 250 } as const;

/** Brand colours outside light/dark: the app icon and splash. */
export const brand = { splash: '#101114', accent: '#AEB6F7' } as const;
