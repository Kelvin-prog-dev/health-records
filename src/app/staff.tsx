import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { audit } from '@/db/audit';
import { countActiveAdmins, createUser, listUsers, pinProblem, ROLE_HINTS, ROLE_LABELS, updateUser, type Role, type User } from '@/db/users';
import { useSession } from '@/session';
import { Button } from '@/ui/button';
import { Choice, FormSection, TextField } from '@/ui/fields';
import { Badge, Chevron, Empty, Header, Page, Row } from '@/ui/layout';
import { Text } from '@/ui/text';
import { space } from '@/ui/tokens';
import { useToast } from '@/ui/toast';

const ROLE_OPTIONS = (['clinician', 'clerk', 'admin'] as Role[]).map((r) => ({ value: r, label: ROLE_LABELS[r] }));

export default function StaffScreen() {
  const db = useSQLiteContext();
  const { user } = useSession();
  const toast = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [editing, setEditing] = useState<User | 'new' | null>(null);

  const load = useCallback(async () => setUsers(await listUsers(db, true)), [db]);
  useEffect(() => {
    let alive = true;
    listUsers(db, true).then((u) => alive && setUsers(u));
    return () => {
      alive = false;
    };
  }, [db]);

  if (user?.role !== 'admin') {
    return (
      <View style={{ flex: 1 }}>
        <Header back title="Staff" />
        <Empty icon="lock-outline" title="Only the facility in-charge can manage staff" />
      </View>
    );
  }

  if (editing) {
    return (
      <StaffForm
        existing={editing === 'new' ? null : editing}
        isSelf={editing !== 'new' && editing.id === user.id}
        onDone={async (msg) => {
          setEditing(null);
          await load();
          if (msg) toast(msg);
        }}
      />
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Header back title="Staff" action={{ icon: 'account-plus-outline', label: 'Add staff member', onPress: () => setEditing('new') }} />
      <Page footer={<Button label="Add staff member" icon="account-plus-outline" onPress={() => setEditing('new')} />} contentStyle={{ padding: 0, gap: 0 }}>
        {users.map((u) => (
          <Row key={u.id} onPress={() => setEditing(u)} accessibilityLabel={`${u.name}, ${ROLE_LABELS[u.role]}`}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyBold" tone={u.active ? 'ink' : 'muted'}>
                {u.name}
              </Text>
              <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
                <Text variant="caption" tone="muted">
                  {ROLE_LABELS[u.role]}
                </Text>
                {u.id === user.id && <Badge label="You" />}
                {!u.active && <Badge label="Removed" tone="soon" />}
              </View>
            </View>
            <Chevron />
          </Row>
        ))}
        <Text variant="caption" tone="muted" style={{ padding: space.lg }}>
          Staff accounts belong to this phone. On a second phone, add the same people there.
        </Text>
      </Page>
    </View>
  );
}

function StaffForm({ existing, isSelf, onDone }: { existing: User | null; isSelf: boolean; onDone: (msg?: string) => void }) {
  const db = useSQLiteContext();
  const { user } = useSession();
  const [name, setName] = useState(existing?.name ?? '');
  const [role, setRole] = useState<Role>(existing?.role ?? 'clinician');
  const [pin, setPin] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);

  async function save() {
    const e = {
      name: existing || name.trim().length >= 3 ? null : 'Enter the full name.',
      pin: existing && !pin ? null : pinProblem(pin),
      role: null as string | null,
    };
    if (existing?.role === 'admin' && role !== 'admin' && (await countActiveAdmins(db)) <= 1) {
      e.role = 'There must be at least one facility in-charge.';
    }
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    setSaving(true);
    try {
      if (existing) {
        await updateUser(db, existing.id, { role, pin: pin || undefined });
        await audit(db, user?.id ?? null, 'update_user', existing.id);
        onDone(pin ? 'PIN reset and details saved' : 'Details saved');
      } else {
        const id = await createUser(db, name, role, pin);
        await audit(db, user?.id ?? null, 'create_user', id);
        onDone(`${name.trim()} added`);
      }
    } catch (err) {
      Alert.alert('Staff member not saved', `${err instanceof Error ? err.message : String(err)}

Nothing was lost. Try again, and if it keeps happening, restart the app.`);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive() {
    if (!existing) return;
    if (existing.active && existing.role === 'admin' && (await countActiveAdmins(db)) <= 1) {
      Alert.alert('Cannot remove', 'There must be at least one facility in-charge.');
      return;
    }
    Alert.alert(
      existing.active ? `Remove ${existing.name}?` : `Restore ${existing.name}?`,
      existing.active ? 'They will no longer be able to open the app. Their past records stay.' : 'They will be able to open the app again with their PIN.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: existing.active ? 'Remove' : 'Restore',
          style: existing.active ? 'destructive' : 'default',
          onPress: async () => {
            await updateUser(db, existing.id, { active: !existing.active });
            await audit(db, user?.id ?? null, 'update_user', existing.id);
            onDone(existing.active ? `${existing.name} removed` : `${existing.name} restored`);
          },
        },
      ],
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Header back={false} subtitle="Staff" title={existing ? existing.name : 'Add staff member'} action={{ icon: 'close', label: 'Cancel', onPress: () => onDone() }} />
      <Page footer={<Button label={existing ? 'Save' : 'Add staff member'} icon="check" onPress={save} loading={saving} />}>
        {!existing && <TextField label="Full name" value={name} onChangeText={setName} error={errors.name} autoCapitalize="words" />}
        <FormSection title="Role">
          <Choice label="What can they do?" value={role} onChange={setRole} options={ROLE_OPTIONS} error={errors.role} hint={ROLE_HINTS[role]} />
        </FormSection>
        <FormSection title={existing ? 'Reset PIN' : 'PIN'}>
          <TextField
            label={existing ? 'New PIN' : 'PIN'}
            optional={!!existing}
            hint={existing ? 'Leave empty to keep the current PIN.' : 'Tell them their PIN in person. They use it to open the app.'}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            value={pin}
            onChangeText={setPin}
            error={errors.pin}
          />
        </FormSection>
        {existing && !isSelf && (
          <Button kind="quiet" icon={existing.active ? 'account-remove-outline' : 'account-check-outline'} label={existing.active ? 'Remove from this phone' : 'Restore access'} onPress={toggleActive} />
        )}
      </Page>
    </View>
  );
}
