import { File, Paths } from 'expo-file-system';
import { useFocusEffect } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { audit } from '@/db/audit';
import { monthlySummary, summaryToCsv, type ReportSection } from '@/db/reports';
import { currentMonth, monthRange, shiftMonth } from '@/domain/dates';
import { useSession } from '@/session';
import { Button, IconButton } from '@/ui/button';
import { Header, ListHeading } from '@/ui/layout';
import { Text } from '@/ui/text';
import { color, space } from '@/ui/tokens';

export default function ReportsScreen() {
  const db = useSQLiteContext();
  const { facility, user } = useSession();
  const [month, setMonth] = useState(currentMonth());
  const [sections, setSections] = useState<ReportSection[]>([]);
  const [exporting, setExporting] = useState(false);
  const { label } = monthRange(month);
  const isCurrent = month === currentMonth();

  const load = useCallback(async () => {
    setSections(await monthlySummary(db, month));
  }, [db, month]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function exportCsv() {
    if (!facility) return;
    setExporting(true);
    try {
      const csv = summaryToCsv(sections, facility, label);
      const file = new File(Paths.cache, `summary-${facility.mflCode}-${month}.csv`);
      if (file.exists) file.delete();
      file.create();
      file.write(csv);
      await audit(db, user?.id ?? null, 'export_report', month);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: `Monthly summary, ${label}` });
      } else {
        Alert.alert('Saved', `The summary was saved as ${file.name}.`);
      }
    } catch (e) {
      Alert.alert('Could not export', e instanceof Error ? e.message : String(e));
    } finally {
      setExporting(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: color.page }}>
      <Header subtitle={facility?.name} title="Monthly summary">
        <View style={styles.monthRow}>
          <IconButton icon="chevron-left" label="Previous month" onPress={() => setMonth((m) => shiftMonth(m, -1))} onMaroon />
          <Text variant="heading" tone="onMaroon" style={{ flex: 1, textAlign: 'center' }} accessibilityLiveRegion="polite">
            {label}
          </Text>
          {isCurrent ? (
            <View style={{ width: 48 }} />
          ) : (
            <IconButton icon="chevron-right" label="Next month" onPress={() => setMonth((m) => shiftMonth(m, 1))} onMaroon />
          )}
        </View>
      </Header>

      <ScrollView contentContainerStyle={{ paddingBottom: space.xxl }}>
        {isCurrent && (
          <Text variant="caption" tone="muted" style={{ paddingHorizontal: space.lg, paddingTop: space.md }}>
            This month is still running. Figures include everything recorded on this phone or synced to it so far.
          </Text>
        )}
        {sections.map((s) => (
          <View key={s.title}>
            <ListHeading title={s.title} />
            {s.rows.map((r) => (
              <View key={r.label} style={styles.row} accessible accessibilityLabel={`${r.label}: ${r.value}${r.detail ? `, ${r.detail}` : ''}`}>
                <View style={{ flex: 1 }}>
                  <Text>{r.label}</Text>
                  {r.detail && r.value > 0 && (
                    <Text variant="caption" tone="muted">
                      {r.detail.replace(' · ', ', ')}
                    </Text>
                  )}
                </View>
                <Text variant="heading" tone={r.value ? 'ink' : 'muted'} style={styles.value}>
                  {r.value}
                </Text>
              </View>
            ))}
          </View>
        ))}
        <View style={{ padding: space.lg, gap: space.sm }}>
          <Button label="Export as spreadsheet (CSV)" icon="file-delimited-outline" kind="secondary" onPress={exportCsv} loading={exporting} />
          <Text variant="caption" tone="muted">
            Share it by WhatsApp or email, or open it in Excel to copy the figures into KHIS.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  monthRow: { flexDirection: 'row', alignItems: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
    gap: space.md,
  },
  value: { minWidth: 48, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
