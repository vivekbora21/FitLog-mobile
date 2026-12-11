// Palettes and layout tokens. Components read the active palette through `useTheme()` / `makeStyles()`
// (see ThemeProvider) so a theme switch re-renders in place.

export const lightColors = {
  // Light slate backgrounds & surfaces
  background: '#F1F5F9',
  canvas: '#E2E8F0',
  surface: '#FFFFFF',
  surfaceElevated: '#F8FAFC',
  surfaceCardElevated: '#FFFFFF',
  surfaceHover: '#EEF2F6',
  surfaceHighlighted: '#F0FDFA',
  tabBar: 'rgba(255, 255, 255, 0.97)',

  // Borders
  border: '#CBD5E1',
  borderSubtle: '#CBD5E1',
  borderBright: '#94A3B8',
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

  // Dark Obsidian Hero Cards (always dark scrim regardless of light/dark chrome)
  heroSurface: '#132035',
  heroBorder: 'rgba(52, 211, 153, 0.42)',
  heroScrim: 'rgba(15, 25, 42, 0.24)',
  heroShadow: '#0F766E',
  heroTextPrimary: '#F8FAFC',
  heroTextSecondary: '#CBD5E1',
  heroEmerald: '#34D399',
  heroCyan: '#38BDF8',
  heroAmber: '#FBBF24',
  heroDanger: '#FB7185',
};

export const darkColors: typeof lightColors = {
  ...lightColors,
  // Dark slate backgrounds & surfaces (layered so cards, elevated tiles, and borders remain crisp on mobile)
  background: '#0D131E',
  canvas: '#141C2B',
  surface: '#182234',
  surfaceElevated: '#28364F',
  surfaceCardElevated: '#1F2B40',
  surfaceHover: '#334463',
  surfaceHighlighted: '#13302F',
  tabBar: 'rgba(24, 34, 52, 0.96)',

  border: '#2F3E57',
  borderSubtle: '#3D4F6E',
  borderBright: '#546A8F',
  borderGlow: 'rgba(52, 211, 153, 0.50)',

  primary: '#10B981',
  primaryHover: '#34D399',
  primaryLight: '#34D399',
  primaryGlow: 'rgba(16, 185, 129, 0.20)',
  primarySurface: 'rgba(16, 185, 129, 0.18)',
  tealTint: 'rgba(16, 185, 129, 0.22)',

  // Dark-mode Functional & Nutrition Semantic Palette
  cyan: '#38BDF8',
  cyanGlow: 'rgba(56, 189, 248, 0.18)',
  violet: '#C4B5FD',
  amber: '#FBBF24',
  amberGlow: 'rgba(251, 191, 36, 0.18)',
  rose: '#FB7185',
  roseGlow: 'rgba(251, 113, 133, 0.18)',
  blue: '#60A5FA',
  calories: '#FB923C',
  protein: '#38BDF8',
  carbs: '#FBBF24',
  fat: '#C4B5FD',

  track: 'rgba(148, 163, 184, 0.24)',

  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  textInverse: '#0D131E',

  // Statuses
  success: '#34D399',
  warning: '#FBBF24',
  error: '#F87171',
  errorBackground: 'rgba(248, 113, 113, 0.16)',
  errorBorder: 'rgba(248, 113, 113, 0.40)',

  heroBorder: 'rgba(52, 211, 153, 0.52)',
};

export type Palette = typeof lightColors;

export function shadowsFor(isDark: boolean) {
  return {
    card: {
      shadowColor: isDark ? '#000000' : '#0F172A',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: isDark ? 0.36 : 0.08,
      shadowRadius: 16,
      elevation: 4,
    },
    elevated: {
      shadowColor: isDark ? '#000000' : '#0F172A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isDark ? 0.26 : 0.06,
      shadowRadius: 10,
      elevation: 3,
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

export const typography = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

