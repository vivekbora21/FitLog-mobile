// Palettes and layout tokens. Components read the active palette through `useTheme()` / `makeStyles()`
// (see ThemeProvider) so a theme switch re-renders in place.

export const lightColors = {
  // Light slate backgrounds & surfaces
  background: '#F6F8FA',
  canvas: '#EEF2F6',
  surface: '#FFFFFF',
  surfaceElevated: '#F8FAFC',
  surfaceCardElevated: '#FFFFFF',
  surfaceHover: '#EEF2F6',
  surfaceHighlighted: '#F0FDFA',
  tabBar: 'rgba(255, 255, 255, 0.97)',

  // Borders
  border: '#E2E8F0',
  borderSubtle: '#E2E8F0',
  borderBright: '#CBD5E1',
  borderGlow: 'rgba(15, 118, 110, 0.35)',

  // Primary Accent - FitLog Athletic Emerald / Teal
  primary: '#0F766E', // requested emerald/teal accent
  primaryHover: '#0D645D',
  primaryLight: '#059669', // slightly deeper emerald so it stays legible on white
  primaryGlow: 'rgba(16, 185, 129, 0.15)',
  primarySurface: 'rgba(15, 118, 110, 0.10)',
  tealTint: '#DCEFEA',

  // Functional Accents
  cyan: '#0284C7',
  cyanGlow: 'rgba(2, 132, 199, 0.15)',
  violet: '#7C3AED',
  amber: '#D97706',
  amberGlow: 'rgba(217, 119, 6, 0.15)',
  rose: '#E11D48',
  roseGlow: 'rgba(225, 29, 72, 0.15)',
  blue: '#2563EB',

  // Macro & Nutrition Semantic Palette (shared with Web globals.css)
  calories: '#EA580C',
  protein: '#0284C7',
  carbs: '#D97706',
  fat: '#7C3AED',

  // Progress tracks — translucent so they read on both surface and surfaceElevated
  track: 'rgba(100, 116, 139, 0.14)',

  // Text
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  textInverse: '#FFFFFF',

  // Statuses
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  errorBackground: 'rgba(239, 68, 68, 0.12)',
  errorBorder: 'rgba(239, 68, 68, 0.3)',
};

export const darkColors: typeof lightColors = {
  ...lightColors,
  // Dark slate backgrounds & surfaces
  background: '#080B11',
  canvas: '#0B0F19',
  surface: '#111827',
  surfaceElevated: '#1E293B',
  surfaceCardElevated: '#1E293B',
  surfaceHover: '#283548',
  surfaceHighlighted: '#0F2423',
  tabBar: 'rgba(17, 24, 39, 0.97)',

  border: '#1F2937',
  borderSubtle: '#334155',
  borderBright: '#475569',
  borderGlow: 'rgba(15, 118, 110, 0.4)',

  primary: '#10B981',
  primaryHover: '#34D399',
  primaryLight: '#34D399',
  primarySurface: 'rgba(16, 185, 129, 0.14)',
  tealTint: 'rgba(16, 185, 129, 0.20)',

  // Dark-mode Functional & Nutrition Semantic Palette (matches Web dark globals.css)
  cyan: '#38BDF8',
  cyanGlow: 'rgba(56, 189, 248, 0.16)',
  violet: '#A78BFA',
  amber: '#FBBF24',
  amberGlow: 'rgba(251, 191, 36, 0.16)',
  rose: '#FB7185',
  roseGlow: 'rgba(251, 113, 133, 0.16)',
  calories: '#FB923C',
  protein: '#38BDF8',
  carbs: '#FBBF24',
  fat: '#A78BFA',

  track: 'rgba(148, 163, 184, 0.16)',

  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  textInverse: '#080B11',
};

export type Palette = typeof lightColors;

export function shadowsFor(isDark: boolean) {
  return {
    card: {
      shadowColor: isDark ? '#000000' : '#0F172A',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: isDark ? 0.35 : 0.05,
      shadowRadius: 20,
      elevation: 4,
    },
    elevated: {
      shadowColor: isDark ? '#000000' : '#0F172A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isDark ? 0.25 : 0.04,
      shadowRadius: 10,
      elevation: 2,
    },
    glow: {
      shadowColor: '#10B981',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: isDark ? 0.35 : 0.20,
      shadowRadius: 14,
      elevation: 5,
    },
  };
}

export type Shadows = ReturnType<typeof shadowsFor>;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const radius = {
  sm: 6,
  md: 10,
  lg: 16,
  xl: 20,
  full: 9999,
};

export const motion = {
  fast: 150,
  normal: 250,
  slow: 420,
};

export const breakpoints = {
  compact: 360,
  phone: 430,
  tablet: 768,
  desktop: 1024,
};

export const typography = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

