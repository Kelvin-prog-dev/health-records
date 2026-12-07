import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { RefreshControl, SectionList, StyleSheet, View } from 'react-native';

import { DueRow } from '@/components/due-row';
import { SyncLine } from '@/components/sync-line';
import { getDueItems, type DueItem } from '@/db/due';
import { addDays, formatDate, today } from '@/domain/dates';
import { useSession } from '@/session';
import { useSync } from '@/sync/use-auto-sync';
import { Button } from '@/ui/button';
import { Empty, Header, ListHeading } from '@/ui/layout';
import { Text } from '@/ui/text';
import { color, space } from '@/ui/tokens';

export default function TodayScreen() {
  const db = useSQLiteContext();
  const { facility } = useSession();
  const sync = useSync();
  const [items, setItems] = useState<DueItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    setItems(await getDueItems(db, { until: addDays(today(), 7) }));
    setLoaded(true);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const sections = useMemo(() => {
    const t = today();
    const overdue = items.filter((i) => i.due < t);
    const due = items.filter((i) => i.due === t);
    const week = items.filter((i) => i.due > t);
    return [
      { key: 'overdue', title: 'Overdue', tone: 'maroon' as const, data: overdue },
      { key: 'today', title: 'Due today', tone: 'ink' as const, data: due },
      { key: 'week', title: 'Next 7 days', tone: 'ink' as const, data: week },
    ].filter((s) => s.data.length > 0);
  }, [items]);

  const counts = {
    overdue: items.filter((i) => i.due < today()).length,
    today: items.filter((i) => i.due === today()).length,
  };

  const refresh = async () => {
    await sync.syncNow();
    await load();
  };

  return (
    <View style={{ flex: 1, backgroundColor: color.page }}>
      <Header subtitle={facility?.name} title={formatDate(today(), true)}>
        <View style={styles.summary}>
          <Text variant="body" tone="onMaroon">
            {counts.overdue > 0 ? `${counts.overdue} overdue, ` : ''}
            {counts.today} due today
          </Text>
          <SyncLine />
        </View>
      </Header>
      <SectionList
        sections={sections}
        keyExtractor={(i) => `${i.patient_id}-${i.type}`}
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={sync.syncing} onRefresh={refresh} colors={[color.maroon]} />}
        renderSectionHeader={({ section }) => (
          <View style={{ backgroundColor: color.page }}>
            <ListHeading title={section.title} count={section.data.length} tone={section.tone} />
          </View>
        )}
        renderItem={({ item }) => <DueRow item={item} onChanged={load} />}
        ListEmptyComponent={
          loaded ? (
            <Empty
              icon="calendar-check-outline"
              title="No one is due this week"
              body="When you record a visit with a next visit date, the patient appears here on that day, with a button to send an SMS reminder."
              action={<Button label="Find or register a patient" kind="secondary" icon="account-search-outline" onPress={() => router.navigate('/patients')} />}
            />
          ) : undefined
        }
        contentContainerStyle={{ paddingBottom: space.xxl }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { paddingHorizontal: space.sm, gap: space.xs },
});
