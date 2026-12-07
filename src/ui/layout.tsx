import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dayOfMonth, monthShort, type ISODate } from '@/domain/dates';

import { IconButton, type IconName } from './button';
import { Text } from './text';
import { color, radius, space, TOUCH } from './tokens';

/**
 * The maroon band at the top of every screen: the "cover" of the register.
 * It holds the screen title, an optional back button and one optional action.
 */
export function Header({
  title,
  subtitle,
  back,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  action?: { icon: IconName; label: string; onPress: () => void };
  children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + space.sm }]}>
      <StatusBar style="light" />
      <View style={styles.headerRow}>
        {back && <IconButton icon="arrow-left" label="Go back" onPress={() => router.back()} onMaroon />}
        <View style={{ flex: 1, paddingLeft: back ? 0 : space.xs }}>
          {subtitle && (
            <Text variant="caption" tone="onMaroonMuted" numberOfLines={1}>
              {subtitle}
            </Text>
          )}
          <Text variant="title" tone="onMaroon" numberOfLines={2} accessibilityRole="header">
            {title}
          </Text>
        </View>
        {action && <IconButton icon={action.icon} label={action.label} onPress={action.onPress} onMaroon />}
      </View>
      {children}
    </View>
  );
}

/** Scrollable page body that keeps fields above the keyboard. */
export function Page({
  children,
  footer,
  contentStyle,
}: {
  children: ReactNode;
  footer?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={{ flex: 1, backgroundColor: color.page }}
        contentContainerStyle={[styles.page, contentStyle]}
        keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {footer && <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>{footer}</View>}
    </KeyboardAvoidingView>
  );
}

/** A ruled register row. */
export function Row({
  children,
  onPress,
  accessibilityLabel,
  style,
}: {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const content = <View style={[styles.row, style]}>{children}</View>;
  if (!onPress) return content;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => pressed && { backgroundColor: color.maroonTint }}>
      {content}
    </Pressable>
  );
}

export const Rule = () => <View style={styles.rule} />;

/** The register's date column: big day number, small month. */
export function DateBlock({ date, tone = 'ink' }: { date: ISODate; tone?: 'ink' | 'maroon' | 'amber' | 'muted' }) {
  return (
    <View style={styles.dateBlock} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text variant="numeral" tone={tone}>
        {dayOfMonth(date)}
      </Text>
      <Text variant="label" tone={tone === 'ink' ? 'muted' : tone}>
        {monthShort(date)}
      </Text>
    </View>
  );
}

type BadgeTone = 'overdue' | 'soon' | 'done' | 'neutral';

const badgeColors: Record<BadgeTone, { bg: string; fg: string }> = {
  overdue: { bg: color.maroon, fg: color.onMaroon },
  soon: { bg: color.amberTint, fg: color.amber },
  done: { bg: color.greenTint, fg: color.green },
  neutral: { bg: color.maroonTint, fg: color.maroonDeep },
};

export function Badge({ label, tone = 'neutral', icon }: { label: string; tone?: BadgeTone; icon?: IconName }) {
  const c = badgeColors[tone];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      {icon && <MaterialCommunityIcons name={icon} size={14} color={c.fg} />}
      <Text variant="caption" style={{ color: c.fg, fontFamily: 'AtkinsonHyperlegible_700Bold' }}>
        {label}
      </Text>
    </View>
  );
}

/** Empty screens invite the next action. */
export function Empty({
  icon,
  title,
  body,
  action,
}: {
  icon: IconName;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.empty}>
      <MaterialCommunityIcons name={icon} size={40} color={color.maroon} />
      <Text variant="heading" style={{ textAlign: 'center' }}>
        {title}
      </Text>
      {body && (
        <Text tone="muted" style={{ textAlign: 'center', maxWidth: 320 }}>
          {body}
        </Text>
      )}
      {action}
    </View>
  );
}

/** Group title inside a list, e.g. "Overdue" on the Today screen. */
export function ListHeading({ title, count, tone = 'ink' }: { title: string; count?: number; tone?: 'ink' | 'maroon' | 'amber' }) {
  return (
    <View style={styles.listHeading} accessibilityRole="header">
      <Text variant="heading" tone={tone}>
        {title}
      </Text>
      {count != null && (
        <Text variant="bodyBold" tone="muted">
          {count}
        </Text>
      )}
    </View>
  );
}

/** Small label/value pair used on the patient card and detail screens. */
export function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <View style={styles.fact}>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      {typeof value === 'string' ? <Text variant="bodyBold">{value}</Text> : value}
    </View>
  );
}

export const Chevron = () => <MaterialCommunityIcons name="chevron-right" size={24} color={color.inkMuted} />;

export function Banner({ icon, children, tone = 'neutral' }: { icon: IconName; children: ReactNode; tone?: BadgeTone }) {
  const c = badgeColors[tone === 'overdue' ? 'neutral' : tone];
  return (
    <View style={[styles.banner, { backgroundColor: c.bg }]}>
      <MaterialCommunityIcons name={icon} size={20} color={c.fg} />
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: color.maroon,
    paddingHorizontal: space.sm,
    paddingBottom: space.lg,
    gap: space.md,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: TOUCH },
  page: { padding: space.lg, gap: space.xl, paddingBottom: space.xxl * 2 },
  footer: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    backgroundColor: color.page,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.rule,
    gap: space.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    minHeight: 64,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: color.rule },
  dateBlock: {
    width: 52,
    alignItems: 'center',
    alignSelf: 'stretch',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: color.rule,
    paddingRight: space.md,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  empty: { alignItems: 'center', gap: space.md, paddingVertical: space.xxl * 1.5, paddingHorizontal: space.xl },
  listHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingHorizontal: space.lg,
    paddingTop: space.xl,
    paddingBottom: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: color.ink,
  },
  fact: { gap: 2, minWidth: '45%', flexGrow: 1 },
  banner: { flexDirection: 'row', gap: space.sm, padding: space.md, borderRadius: radius.md, alignItems: 'flex-start' },
});
