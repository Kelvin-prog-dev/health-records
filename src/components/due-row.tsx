import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Alert, View } from 'react-native';

import { fullName } from '@/db/patients';
import type { DueItem } from '@/db/due';
import { daysBetween, formatAge, relativeDue, today } from '@/domain/dates';
import { PROGRAMME_LABELS } from '@/domain/schedules';
import { useSession } from '@/session';
import { sendReminder } from '@/sms/reminders';
import { IconButton } from '@/ui/button';
import { Badge, DateBlock, Row } from '@/ui/layout';
import { Text } from '@/ui/text';
import { useToast } from '@/ui/toast';
import { patientHref, editPatientHref } from '@/routes';

/** One appointment in the register: date column, who and why, and the reminder action. */
export function DueRow({ item, onChanged, showName = true }: { item: DueItem; onChanged: () => void; showName?: boolean }) {
  const db = useSQLiteContext();
  const { facility, smsLanguage, user } = useSession();
  const toast = useToast();
  const diff = daysBetween(today(), item.due);
  const tone = diff < 0 ? 'maroon' : diff <= 1 ? 'amber' : 'ink';
  const who =
    item.type === 'immunization' && item.caregiver_name
      ? `${formatAge(item.birth_date)}, caregiver ${item.caregiver_name}`
      : formatAge(item.birth_date);

  async function remind() {
    if (!item.phone) {
      Alert.alert('No phone number', 'Add a phone number to this patient to send reminders.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Edit patient', onPress: () => router.push(editPatientHref(item.patient_id)) },
      ]);
      return;
    }
    if (!item.sms_consent) {
      Alert.alert(
        'No SMS consent',
        'This patient has not agreed to SMS reminders. Ask them at the next visit and update their details.',
      );
      return;
    }
    try {
      const status = await sendReminder(db, item, facility?.name ?? 'the dispensary', smsLanguage, user);
      if (status === 'sent') toast('Reminder sent');
      onChanged();
    } catch (e) {
      Alert.alert('Reminder not sent', e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <Row
      onPress={() => router.push(patientHref(item.patient_id))}
      accessibilityLabel={`${fullName(item)}, ${PROGRAMME_LABELS[item.type]}, ${relativeDue(item.due)}`}>
      <DateBlock date={item.due} tone={tone} />
      <View style={{ flex: 1, gap: 2 }}>
        {showName && (
          <Text variant="bodyBold" numberOfLines={1}>
            {fullName(item)}
          </Text>
        )}
        <Text variant={showName ? 'body' : 'bodyBold'} numberOfLines={1}>
          {PROGRAMME_LABELS[item.type]}
        </Text>
        {showName && (
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {who}
          </Text>
        )}
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
          <Badge label={relativeDue(item.due)} tone={diff < 0 ? 'overdue' : diff <= 1 ? 'soon' : 'neutral'} />
          {item.reminded_at && <Badge label="Reminded" tone="done" icon="check" />}
        </View>
      </View>
      <IconButton icon={item.reminded_at ? 'message-check-outline' : 'message-text-outline'} label={`Send SMS reminder to ${fullName(item)}`} onPress={remind} />
    </Row>
  );
}
