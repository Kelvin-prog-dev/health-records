/** Design tokens. See docs/design.md for the reasoning behind each choice. */
export const color = {
  maroon: '#7A1F2B',
  maroonDeep: '#561520',
  maroonTint: '#F7EBED',
  page: '#FFFFFF',
  ink: '#201A1B',
  inkMuted: '#6E6467',
  rule: '#E8E1E2',
  field: '#FBF8F8',
  amber: '#9A5B00',
  amberTint: '#FBF1E3',
  green: '#2E6B45',
  greenTint: '#E9F3EC',
  onMaroon: '#FFFFFF',
  onMaroonMuted: '#E9C9CE',
} as const;

export const font = {
  regular: 'AtkinsonHyperlegible_400Regular',
  bold: 'AtkinsonHyperlegible_700Bold',
} as const;

/** Type scale in sp, with line heights. */
export const type = {
  numeral: { fontFamily: font.bold, fontSize: 30, lineHeight: 34 },
  title: { fontFamily: font.bold, fontSize: 24, lineHeight: 30 },
  heading: { fontFamily: font.bold, fontSize: 19, lineHeight: 26 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 24 },
  bodyBold: { fontFamily: font.bold, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: font.bold, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 6, md: 10, pill: 999 } as const;

/** Minimum touch target. */
export const TOUCH = 48;
