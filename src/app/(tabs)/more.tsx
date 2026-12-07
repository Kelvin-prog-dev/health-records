import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { setMeta } from '@/db/device';
import { today } from '@/domain/dates';
import { can, ROLE_LABELS } from '@/db/users';
import { useSession } from '@/session';
import { reminderText } from '@/sms/reminders';
import { isFirebaseConfigured } from '@/sync/firebase';
import { useSync } from '@/sync/use-auto-sync';
import { Button, type IconName } from '@/ui/button';
import { Choice } from '@/ui/fields';
import { Badge, Chevron, Header, ListHeading, Row } from '@/ui/layout';
import { Text } from '@/ui/text';
import { color, space } from '@/ui/tokens';

function LinkRow({ icon, title, detail, onPress }: { icon: IconName; title: string; detail?: string; onPress: () => void }) {
  return (
    <Row onPress={onPress} accessibilityLabel={title}>
      <MaterialCommunityIcons name={icon} size={24} color={color.maroon} />
      <View style={{ flex: 1 }}>
        <Text variant="bodyBold">{title}</Text>
        {detail && (
          <Text variant="caption" tone="muted">
            {detail}
          </Text>
        )}
      </View>
      <Chevron />
    </Row>
  );
}

export default function MoreScreen() {
  const db = useSQLiteContext();
  const { facility, user, smsLanguage, logout, reload } = useSession();
  const sync = useSync();
  const { refresh } = sync;

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const lastSync = sync.lastSyncAt ? new Date(sync.lastSyncAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Never';

  return (
    <View style={{ flex: 1, backgroundColor: color.page }}>
      <Header subtitle={facility ? `${facility.name}, MFL ${facility.mflCode}` : undefined} title={user?.name ?? 'More'}>
        <Text tone="onMaroonMuted" style={{ paddingHorizontal: space.sm }}>
          {user ? ROLE_LABELS[user.role] : ''}
        </Text>
      </Header>

      <ScrollView contentContainerStyle={{ paddingBottom: space.xxl }}>
        <ListHeading title="Sync" />
        <View style={styles.block}>
          <View style={styles.syncStatus}>
            {sync.pending > 0 ? (
              <Badge label={`${sync.pending} waiting to sync`} tone="soon" icon="cloud-upload-outline" />
            ) : (
              <Badge label="Everything synced" tone="done" icon="cloud-check-outline" />
            )}
            <Badge label={sync.online ? 'Online' : 'Offline'} tone={sync.online ? 'done' : 'neutral'} />
          </View>
          <Text variant="caption" tone="muted">
            Last synced: {lastSync}. Syncs on its own when the internet comes back and every 15 minutes.
          </Text>
          {!isFirebaseConfigured && (
            <Text variant="caption" tone="maroon">
              Sync is not set up on this build. Records stay on this phone.
            </Text>
          )}
          {sync.error && isFirebaseConfigured && (
            <Text variant="caption" tone="maroon">
              Last sync failed: {sync.online ? sync.error : 'no internet connection.'} Your records are safe on this phone.
            </Text>
          )}
          <Button label={sync.syncing ? 'Syncing…' : 'Sync now'} icon="sync" kind="secondary" onPress={sync.syncNow} loading={sync.syncing} disabled={!isFirebaseConfigured} />
        </View>
        {sync.conflicts > 0 && (
          <LinkRow
            icon="call-split"
            title={`${sync.conflicts} edit${sync.conflicts === 1 ? '' : 's'} to review`}
            detail="Two phones changed the same detail. See what was kept."
            onPress={() => router.push('/conflicts')}
          />
        )}

        <ListHeading title="SMS reminders" />
        <View style={styles.block}>
          <Choice
            label="Language"
            value={smsLanguage}
            onChange={async (v) => {
              await setMeta(db, 'sms_language', v);
              await reload();
            }}
            options={[
              { value: 'en', label: 'English' },
              { value: 'sw', label: 'Kiswahili' },
            ]}
          />
          <View style={styles.preview}>
            <Text variant="caption" tone="muted">
              Example message
            </Text>
            <Text>
              {reminderText(
                { first_name: 'Amina', caregiver_name: null, type: 'anc', due: today() },
                facility?.name ?? 'the dispensary',
                smsLanguage,
              )}
            </Text>
          </View>
          <Text variant="caption" tone="muted">
            Reminders are sent from this phone using its airtime, so they work without internet.
          </Text>
        </View>

        {can.manageStaff(user) && (
          <>
            <ListHeading title="Facility" />
            <LinkRow icon="account-group-outline" title="Staff" detail="Add staff, change roles, reset PINs" onPress={() => router.push('/staff')} />
          </>
        )}

        <View style={{ padding: space.lg, gap: space.sm }}>
          <Button label="Lock app" icon="lock-outline" kind="secondary" onPress={logout} />
          <Text variant="caption" tone="muted">
            The app also locks itself after 5 minutes in the background.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { padding: space.lg, gap: space.md },
  syncStatus: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  preview: {
    borderLeftWidth: 3,
    borderLeftColor: color.maroon,
    paddingLeft: space.md,
    paddingVertical: space.xs,
    gap: 2,
  },
});
