// Matte dark-slate glass & deep-space observatory tokens for Galaxy Crush

export const COLORS = {
  bgDeep: '#070A14',
  bgMid: '#0D1322',
  bgGlow: '#171E32',

  // Matte dark-slate translucent glass panels
  panelBg: 'rgba(18, 26, 40, 0.82)',
  panelBgDark: 'rgba(10, 15, 25, 0.88)',
  panelBgLight: 'rgba(28, 38, 56, 0.86)',
  panelBorder: 'rgba(148, 174, 206, 0.36)',
  panelBorderGold: 'rgba(232, 186, 98, 0.72)',
  panelHighlight: 'rgba(220, 234, 255, 0.14)',

  // Backwards-compatible aliases
  cardBg: 'rgba(18, 26, 40, 0.82)',
  cardBgLight: 'rgba(28, 38, 56, 0.86)',
  cardBorder: 'rgba(148, 174, 206, 0.36)',
  cardHighlight: 'rgba(220, 234, 255, 0.14)',

  textPrimary: '#F4F8FF',
  textSecondary: '#B4C4D8',
  textMuted: '#7B8FA8',

  cyan: '#6ED4F5',
  blue: '#4A8CE8',
  purple: '#B084E8',
  magenta: '#EC52A6',
  pink: '#FF4B94',
  gold: '#E9B958',
  amber: '#F59F36',
  emerald: '#43E098',
  red: '#FF6076',
  ice: '#9DEEFF',
  asteroid: '#9CA3AF',

  boardFrameTop: '#243044',
  boardFrameBottom: '#101624',
  boardFrame: 'rgba(14, 20, 32, 0.72)',
  boardBorder: 'rgba(148, 174, 206, 0.42)',
  boardInnerWell: 'rgba(9, 13, 22, 0.6)',
  cellEven: 'rgba(22, 30, 48, 0.56)',
  cellOdd: 'rgba(15, 21, 35, 0.62)',
} as const;

export const GRADIENTS = {
  space: ['#080B16', '#0D1322', '#121526'] as [string, string, string],
  playButton: ['#45A8E8', '#2572C8', '#15468A'] as [string, string, string],
  goldButton: ['#F8DC88', '#D99E36', '#9C6214'] as [string, string, string],
  purpleButton: ['#7C62B8', '#4F3B84', '#2F2256'] as [string, string, string],
  dangerButton: ['#F06E82', '#C93852', '#87182E'] as [string, string, string],
  cyanPill: ['#6BD6F5', '#2E86C8', '#174F88'] as [string, string, string],
  panelHeader: ['#243046', '#172032', '#101726'] as [string, string, string],
  boardRim: ['#6A84A8', '#33445E', '#192334'] as [string, string, string],
};

export const BUTTON_LIPS = {
  green: '#0D2F5E',
  gold: '#6B4208',
  purple: '#1F153B',
  danger: '#590C1C',
  cyan: '#0C3158',
  dark: '#070B14',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  xxl: 30,
};

export const RADII = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  pill: 999,
};
