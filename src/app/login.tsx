import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { listUsers, ROLE_LABELS, type User } from '@/db/users';
import { useSession } from '@/session';
import { Header } from '@/ui/layout';
import { Text } from '@/ui/text';
import { color, font, radius, space } from '@/ui/tokens';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'] as const;

export default function LoginScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { facility, login } = useSession();
  const [users, setUsers] = useState<User[]>([]);
  const [selected, setSelected] = useState<User | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    listUsers(db).then((list) => {
      setUsers(list);
      if (list.length === 1) setSelected(list[0]);
    });
  }, [db]);

  async function submit(value: string) {
    if (!selected || checking) return;
    setChecking(true);
    const problem = await login(selected.id, value);
    setChecking(false);
    if (problem) {
      setError(problem);
      setPin('');
    }
  }

  function press(key: (typeof KEYS)[number]) {
    setError(null);
    if (key === 'clear') return setPin('');
    if (key === 'back') return setPin((p) => p.slice(0, -1));
    if (pin.length >= 6) return;
    setPin(pin + key);
  }

  return (
    <View style={{ flex: 1, backgroundColor: color.page }}>
      <Header subtitle={facility?.name} title={selected ? `Hello, ${selected.name.split(' ')[0]}` : 'Who is using the phone?'} />

      {!selected ? (
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + space.xl }}>
          {users.map((u) => (
            <Pressable
              key={u.id}
              accessibilityRole="button"
              accessibilityLabel={`${u.name}, ${ROLE_LABELS[u.role]}`}
              onPress={() => setSelected(u)}
              style={({ pressed }) => [styles.person, pressed && { backgroundColor: color.maroonTint }]}>
              <View style={styles.initials}>
                <Text variant="bodyBold" tone="maroon">
                  {u.name
                    .split(' ')
                    .map((w) => w[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="bodyBold">{u.name}</Text>
                <Text variant="caption" tone="muted">
                  {ROLE_LABELS[u.role]}
                </Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={24} color={color.inkMuted} />
            </Pressable>
          ))}
          <Text variant="caption" tone="muted" style={{ padding: space.lg }}>
            Not on the list? Ask the facility in-charge to add you under More → Staff.
          </Text>
        </ScrollView>
      ) : (
        <View style={[styles.pinArea, { paddingBottom: insets.bottom + space.lg }]}>
          <View style={{ alignItems: 'center', gap: space.md }}>
            <Text tone="muted">Enter your PIN</Text>
            <View style={styles.dots} accessibilityLabel={`${pin.length} digits entered`}>
              {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
                <View key={i} style={[styles.dot, i < pin.length && styles.dotFilled]} />
              ))}
            </View>
            <Text variant="label" tone="maroon" style={{ minHeight: 20, textAlign: 'center' }} accessibilityLiveRegion="assertive">
              {error ?? ''}
            </Text>
          </View>

          <View style={styles.pad}>
            {KEYS.map((k) => (
              <Pressable
                key={k}
                accessibilityRole="button"
                accessibilityLabel={k === 'back' ? 'Delete last digit' : k === 'clear' ? 'Clear PIN' : k}
                onPress={() => press(k)}
                style={({ pressed }) => [styles.key, pressed && { backgroundColor: color.maroonTint }]}>
                {k === 'back' ? (
                  <MaterialCommunityIcons name="backspace-outline" size={26} color={color.ink} />
                ) : k === 'clear' ? (
                  <Text variant="label" tone="muted">
                    Clear
                  </Text>
                ) : (
                  <Text style={styles.keyText}>{k}</Text>
                )}
              </Pressable>
            ))}
          </View>

          <Pressable
            accessibilityRole="button"
            disabled={pin.length < 4 || checking}
            onPress={() => submit(pin)}
            style={({ pressed }) => [
              styles.unlock,
              { backgroundColor: pressed ? color.maroonDeep : color.maroon },
              (pin.length < 4 || checking) && { opacity: 0.45 },
            ]}>
            <Text variant="bodyBold" tone="onMaroon">
              {checking ? 'Checking…' : 'Open'}
            </Text>
          </Pressable>

          {users.length > 1 && (
            <Pressable accessibilityRole="button" onPress={() => { setSelected(null); setPin(''); setError(null); }} style={styles.switch}>
              <Text variant="label" tone="maroon">
                Not {selected.name.split(' ')[0]}? Choose another person
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 72,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  initials: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: color.maroonTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinArea: { flex: 1, justifyContent: 'space-between', paddingTop: space.xl, paddingHorizontal: space.xl },
  dots: { flexDirection: 'row', gap: space.md, minHeight: 18 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: color.maroon },
  dotFilled: { backgroundColor: color.maroon },
  pad: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: space.sm },
  key: { width: '31%', height: 64, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontFamily: font.bold, fontSize: 28, color: color.ink },
  unlock: { minHeight: 56, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  switch: { alignItems: 'center', paddingVertical: space.md },
});
