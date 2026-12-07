import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { useSync } from '@/sync/use-auto-sync';
import { Text } from '@/ui/text';
import { color } from '@/ui/tokens';

/** One quiet line in the header band saying whether today's work is safely synced. */
export function SyncLine() {
  const sync = useSync();
  const label = sync.syncing
    ? 'Syncing…'
    : sync.pending > 0
      ? `${sync.pending} change${sync.pending === 1 ? '' : 's'} saved on this phone, waiting to sync`
      : sync.lastSyncAt
        ? 'All changes synced'
        : 'Saved on this phone';
  return (
    <View style={styles.syncLine}>
      <MaterialCommunityIcons
        name={sync.pending > 0 ? 'cloud-upload-outline' : 'cloud-check-outline'}
        size={16}
        color={color.onMaroonMuted}
      />
      <Text variant="caption" tone="onMaroonMuted">
        {label}
        {!sync.online && sync.pending > 0 ? ' (offline)' : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  syncLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
