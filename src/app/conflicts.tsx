import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { useSync } from '@/sync/use-auto-sync';
import { Button } from '@/ui/button';
import { Empty, Header, Page, Row } from '@/ui/layout';
import { Text } from '@/ui/text';
import { space } from '@/ui/tokens';
import { patientHref } from '@/routes';

interface ConflictRow {
  id: number;
  record_id: string;
  field: string;
  kept_value: string | null;
  lost_value: string | null;
  detected_at: string;
  first_name: string | null;
  last_name: string | null;
}

const FIELD_LABELS: Record<string, string> = {
  first_name: 'First name',
  last_name: 'Last name',
  sex: 'Sex',
  birth_date: 'Date of birth',
  dob_estimated: 'Age estimated',
  phone: 'Phone',
  village: 'Village',
  caregiver_name: 'Caregiver',
  sms_consent: 'SMS consent',
  deleted: 'Removed',
};

const show = (json: string | null) => {
  const v = json == null ? null : JSON.parse(json);
  if (v === null || v === '') return 'empty';
  if (v === 1 || v === true) return 'yes';
  if (v === 0 || v === false) return 'no';
  return String(v);
};

/**
 * When two phones change the same detail while offline, the later change is kept
 * and the other is listed here, so nothing is lost without someone seeing it.
 */
export default function ConflictsScreen() {
  const db = useSQLiteContext();
  const { refresh } = useSync();
  const [rows, setRows] = useState<ConflictRow[]>([]);

  const query = useCallback(
    () =>
      db.getAllAsync<ConflictRow>(
        `SELECT c.*, p.first_name, p.last_name FROM conflicts c LEFT JOIN patients p ON p.id = c.record_id
         WHERE c.resolved = 0 ORDER BY c.detected_at DESC`,
      ),
    [db],
  );
  const load = useCallback(async () => setRows(await query()), [query]);

  useEffect(() => {
    let alive = true;
    query().then((r) => alive && setRows(r));
    return () => {
      alive = false;
    };
  }, [query]);

  async function markReviewed(id?: number) {
    if (id) await db.runAsync('UPDATE conflicts SET resolved = 1 WHERE id = ?', id);
    else await db.runAsync('UPDATE conflicts SET resolved = 1 WHERE resolved = 0');
    await load();
    await refresh();
  }

  return (
    <View style={{ flex: 1 }}>
      <Header back title="Edits to review" />
      <Page
        contentStyle={{ padding: 0, gap: 0 }}
        footer={rows.length > 1 ? <Button label="Mark all as reviewed" kind="secondary" onPress={() => markReviewed()} /> : undefined}>
        <Text tone="muted" style={{ padding: space.lg }}>
          Two phones changed the same detail before syncing. The most recent change was kept. If the other value
          was correct, open the patient and edit it.
        </Text>
        {rows.length === 0 ? (
          <Empty icon="check-all" title="Nothing to review" />
        ) : (
          rows.map((r) => (
            <Row key={r.id} style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="bodyBold">
                  {r.first_name} {r.last_name}: {FIELD_LABELS[r.field] ?? r.field}
                </Text>
                <Text>Kept: {show(r.kept_value)}</Text>
                <Text tone="muted">Replaced: {show(r.lost_value)}</Text>
                <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.xs }}>
                  <Button kind="quiet" label="Open patient" onPress={() => router.push(patientHref(r.record_id))} />
                  <Button kind="quiet" label="Reviewed" icon="check" onPress={() => markReviewed(r.id)} />
                </View>
              </View>
            </Row>
          ))
        )}
      </Page>
    </View>
  );
}
