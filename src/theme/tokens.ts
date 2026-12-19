export const COLORS = {
  canvas: '#FFFDF5',
  surface: '#FFFFFF',
  doneCard: '#E5E7EB',
  ink: '#000000',
  yellow: '#FFDE00',
  pink: '#FF5D8F',
  blue: '#38BDF8',
  green: '#4ADE80',
  orange: '#FB923C',
  mutedText: '#374151',
} as const;

export const PRIORITY_COLORS = {
  HIGH: COLORS.pink,
  MEDIUM: COLORS.yellow,
  LOW: COLORS.green,
} as const;

export const BORDERS = {
  thin: 2,
  thick: 3,
  radius: 4,
  priorityBarWidth: 10,
} as const;

export const SHADOWS = {
  sm: 2,
  md: 4,
  lg: 6,
} as const;

export const FONTS = {
  heading: 'SpaceGrotesk_700Bold',
  headingMedium: 'SpaceGrotesk_600SemiBold',
  body: 'PlusJakartaSans_500Medium',
  bodyBold: 'PlusJakartaSans_700Bold',
  mono: 'JetBrainsMono_700Bold',
  monoExtraBold: 'JetBrainsMono_800ExtraBold',
} as const;

export const MOTION = {
  spring: {
    stiffness: 480,
    damping: 30,
    mass: 0.8,
  },
  staggerMs: 40,
  staggerMaxCards: 6,
  staggerEnterY: 16,
  exitDurationMs: 180,
  exitTranslateX: 48,
  exitScale: 0.94,
  exitBezier: [0.4, 0, 1, 1] as const,
  reducedDurationMs: 100,
} as const;
