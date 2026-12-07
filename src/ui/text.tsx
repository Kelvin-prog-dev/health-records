import { Text as RNText, type TextProps } from 'react-native';

import { color, type } from './tokens';

type Variant = keyof typeof type;
type Tone = 'ink' | 'muted' | 'maroon' | 'onMaroon' | 'onMaroonMuted' | 'amber' | 'green';

const tones: Record<Tone, string> = {
  ink: color.ink,
  muted: color.inkMuted,
  maroon: color.maroon,
  onMaroon: color.onMaroon,
  onMaroonMuted: color.onMaroonMuted,
  amber: color.amber,
  green: color.green,
};

export function Text({
  variant = 'body',
  tone = 'ink',
  style,
  ...rest
}: TextProps & { variant?: Variant; tone?: Tone }) {
  return <RNText maxFontSizeMultiplier={1.4} {...rest} style={[type[variant], { color: tones[tone] }, style]} />;
}
