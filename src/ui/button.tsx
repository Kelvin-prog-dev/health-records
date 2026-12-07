import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Text } from './text';
import { color, radius, space, TOUCH } from './tokens';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

type Kind = 'primary' | 'secondary' | 'quiet';

export function Button({
  label,
  onPress,
  kind = 'primary',
  icon,
  disabled,
  loading,
  style,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  kind?: Kind;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
}) {
  const fg = kind === 'primary' ? color.onMaroon : color.maroon;
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        kind === 'primary' && { backgroundColor: pressed ? color.maroonDeep : color.maroon },
        kind === 'secondary' && [styles.secondary, pressed && { backgroundColor: color.maroonTint }],
        kind === 'quiet' && [styles.quiet, pressed && { backgroundColor: color.maroonTint }],
        inactive && styles.disabled,
        style,
      ]}>
      <View style={styles.inner}>
        {loading ? (
          <ActivityIndicator color={fg} />
        ) : (
          icon && <MaterialCommunityIcons name={icon} size={20} color={fg} />
        )}
        <Text variant="bodyBold" style={{ color: fg }}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

/** Round icon-only button, used in the header band. */
export function IconButton({
  icon,
  label,
  onPress,
  onMaroon,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  onMaroon?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [
        styles.icon,
        pressed && { backgroundColor: onMaroon ? color.maroonDeep : color.maroonTint },
      ]}>
      <MaterialCommunityIcons name={icon} size={24} color={onMaroon ? color.onMaroon : color.maroon} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    justifyContent: 'center',
  },
  inner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  secondary: { borderWidth: 1.5, borderColor: color.maroon, backgroundColor: color.page },
  quiet: { minHeight: TOUCH, paddingHorizontal: space.md },
  disabled: { opacity: 0.45 },
  icon: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: TOUCH / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
