import { Platform, type TextStyle } from 'react-native';

const tintColorLight = '#1434A4';
const tintColorDark = '#fff';

export const CategoryColors = {
  yellow: '#FBBF24',
  red: '#EF4444',
  green: '#10B981',
  orange: '#F97316',
  blue: '#3B82F6',
  purple: '#8B5CF6',
  pink: '#EC4899',
  indigo: '#6366F1'
};

export const Colors = {
  light: {
    text: '#0F172A',
    textMuted: '#64748B',
    background: '#F8FAFC',
    surface: '#FFFFFF',
    tint: tintColorLight,
    icon: '#64748B',
    tabIconDefault: '#94A3B8',
    tabIconSelected: tintColorLight,
    border: '#E2E8F0',
    divider: '#E2E8F0',
    primary: '#1434A4',
    primaryLight: '#EFF6FF',
    secondary: '#3B82F6',
    success: '#10B981',
    danger: '#EF4444',
    // Foreground tokens. success/danger stay for bars, dots and tinted backgrounds;
    // these keep small text readable (4.5:1+). Keep them 6-digit hex: screens append alpha.
    primaryText: '#1434A4', // text and icons on primaryLight
    successText: '#047857',
    dangerText: '#DC2626',
    successSolid: '#047857', // green background behind white text
    category: CategoryColors,
  },
  dark: {
    // Tinted toward the brand hue (#1434A4); raised surfaces are lighter than the background.
    text: '#E9ECF5',
    textMuted: '#9AA3BC',
    background: '#0F1320',
    surface: '#1A2032',
    tint: tintColorDark,
    icon: '#9AA3BC',
    tabIconDefault: '#9AA3BC',
    tabIconSelected: tintColorDark,
    border: '#2B3247',
    divider: '#2B3247',
    primary: '#4A6AE5', // fills only (white text 4.7:1); blue text and icons use primaryText
    primaryLight: '#1F2A56',
    secondary: '#60A5FA',
    success: '#34D399',
    danger: '#F87171',
    primaryText: '#AFC0FF', // 7.7:1 on primaryLight, 9.1:1 on surface
    successText: '#34D399',
    dangerText: '#F87171',
    successSolid: '#047857',
    category: CategoryColors,
  },
};

export const Sizing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 40,
  xxxl: 48,
};

export const Border = {
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  pill: 9999,
};

// Text styles. Pick one instead of a literal fontSize; 700 is kept for numbers and titles.
export const Type = {
  hero: { fontSize: 40, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -0.4 },
  display: { fontSize: 34, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -0.3 },
  title: { fontSize: 24, fontWeight: '700' },
  headline: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 16 },
  secondary: { fontSize: 14 },
  caption: { fontSize: 12, fontWeight: '500' },
} satisfies Record<string, TextStyle>;

export const Shadows = {
  sm: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 3.84,
    elevation: 2,
  },
  md: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8.46,
    elevation: 4,
  },
  lg: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16.00,
    elevation: 8,
  }
};

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
