import { MaterialCommunityIcons } from '@expo/vector-icons';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { formatDate, parseISODate, toISODate, type ISODate } from '@/domain/dates';

import { Text } from './text';
import { color, font, radius, space, TOUCH } from './tokens';

function FieldShell({
  label,
  hint,
  error,
  children,
  optional,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <View style={styles.field}>
      <Text variant="label">
        {label}
        {optional && <Text variant="caption" tone="muted">{'  '}optional</Text>}
      </Text>
      {children}
      {error ? (
        <Text variant="caption" tone="maroon" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export function TextField({
  label,
  hint,
  error,
  optional,
  suffix,
  ...input
}: TextInputProps & { label: string; hint?: string; error?: string | null; optional?: boolean; suffix?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <FieldShell label={label} hint={hint} error={error} optional={optional}>
      <View
        style={[
          styles.box,
          focused && styles.boxFocused,
          !!error && styles.boxError,
          input.multiline && { alignItems: 'flex-start' },
        ]}>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={color.inkMuted}
          cursorColor={color.maroon}
          selectionColor={color.maroonTint}
          maxFontSizeMultiplier={1.4}
          {...input}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          style={[styles.input, input.multiline && styles.multiline, input.style]}
        />
        {suffix && (
          <Text variant="body" tone="muted">
            {suffix}
          </Text>
        )}
      </View>
    </FieldShell>
  );
}

export function DateField({
  label,
  value,
  onChange,
  hint,
  error,
  optional,
  minimumDate,
  maximumDate,
  clearable,
}: {
  label: string;
  value: ISODate | null;
  onChange: (v: ISODate | null) => void;
  hint?: string;
  error?: string | null;
  optional?: boolean;
  minimumDate?: ISODate;
  maximumDate?: ISODate;
  clearable?: boolean;
}) {
  const open = () =>
    DateTimePickerAndroid.open({
      value: value ? parseISODate(value) : maximumDate ? parseISODate(maximumDate) : new Date(),
      mode: 'date',
      minimumDate: minimumDate ? parseISODate(minimumDate) : undefined,
      maximumDate: maximumDate ? parseISODate(maximumDate) : undefined,
      onChange: (event, date) => {
        if (event.type === 'set' && date) onChange(toISODate(date));
      },
    });
  return (
    <FieldShell label={label} hint={hint} error={error} optional={optional}>
      <View style={styles.dateRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${value ? formatDate(value, true) : 'not set'}. Tap to choose a date`}
          onPress={open}
          style={({ pressed }) => [styles.box, styles.dateBox, !!error && styles.boxError, pressed && styles.boxFocused]}>
          <Text variant="body" tone={value ? 'ink' : 'muted'} style={{ flex: 1 }}>
            {value ? formatDate(value, true) : 'Choose date'}
          </Text>
          <MaterialCommunityIcons name="calendar-month-outline" size={22} color={color.maroon} />
        </Pressable>
        {clearable && value && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Clear ${label}`}
            onPress={() => onChange(null)}
            style={styles.clear}>
            <MaterialCommunityIcons name="close" size={22} color={color.inkMuted} />
          </Pressable>
        )}
      </View>
    </FieldShell>
  );
}

export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
  hint,
  error,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
  hint?: string;
  error?: string | null;
}) {
  return (
    <FieldShell label={label} hint={hint} error={error}>
      <View style={styles.chips} accessibilityRole="radiogroup">
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onChange(o.value)}
              style={({ pressed }) => [
                styles.chip,
                selected && styles.chipSelected,
                pressed && !selected && { backgroundColor: color.maroonTint },
              ]}>
              {selected && <MaterialCommunityIcons name="check" size={18} color={color.onMaroon} />}
              <Text variant="bodyBold" tone={selected ? 'onMaroon' : 'ink'}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </FieldShell>
  );
}

export function CheckRow({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={({ pressed }) => [styles.check, pressed && { backgroundColor: color.maroonTint }, disabled && { opacity: 0.5 }]}>
      <MaterialCommunityIcons
        name={checked ? 'checkbox-marked' : 'checkbox-blank-outline'}
        size={26}
        color={checked ? color.maroon : color.inkMuted}
      />
      <View style={{ flex: 1 }}>
        <Text variant="body">{label}</Text>
        {hint && (
          <Text variant="caption" tone="muted">
            {hint}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

/** Groups form fields under a heading. The heading is real information, not decoration. */
export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="heading" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.xs + 2 },
  box: {
    minHeight: 52,
    borderWidth: 1.5,
    borderColor: color.rule,
    backgroundColor: color.field,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  boxFocused: { borderColor: color.maroon, backgroundColor: color.page },
  boxError: { borderColor: color.maroon },
  input: { flex: 1, fontFamily: font.regular, fontSize: 17, color: color.ink, paddingVertical: space.sm },
  multiline: { minHeight: 88, textAlignVertical: 'top', paddingTop: space.md },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dateBox: { flex: 1 },
  clear: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: TOUCH,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: color.rule,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  chipSelected: { backgroundColor: color.maroon, borderColor: color.maroon },
  check: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: TOUCH + 4,
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
    borderRadius: radius.sm,
  },
  section: { gap: space.lg },
});
