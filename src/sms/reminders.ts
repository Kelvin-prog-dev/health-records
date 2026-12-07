import * as SMS from 'expo-sms';
import type { SQLiteDatabase } from 'expo-sqlite';

import { audit } from '@/db/audit';
import type { DueItem } from '@/db/due';
import type { SmsLanguage } from '@/db/device';
import { formatDate, parseISODate } from '@/domain/dates';

/**
 * Reminders are sent from the phone's own SMS app using the facility's airtime.
 * This works without internet and costs a normal SMS. The message never contains
 * a diagnosis or programme name (e.g. no "TB" or "ANC"), only the date and facility.
 */

const DAYS_SW = ['Jumapili', 'Jumatatu', 'Jumanne', 'Jumatano', 'Alhamisi', 'Ijumaa', 'Jumamosi'];
const MONTHS_SW = ['Januari', 'Februari', 'Machi', 'Aprili', 'Mei', 'Juni', 'Julai', 'Agosti', 'Septemba', 'Oktoba', 'Novemba', 'Desemba'];

function dateSw(iso: string) {
  const d = parseISODate(iso);
  return `${DAYS_SW[d.getDay()]} ${d.getDate()} ${MONTHS_SW[d.getMonth()]}`;
}

export function reminderText(
  item: Pick<DueItem, 'first_name' | 'type' | 'due' | 'caregiver_name'>,
  facilityName: string,
  lang: SmsLanguage,
) {
  // For children, address the caregiver if we know them.
  const forChild = item.type === 'immunization';
  const name = forChild && item.caregiver_name ? item.caregiver_name.split(' ')[0] : item.first_name;
  if (lang === 'sw') {
    return forChild
      ? `Habari ${name}, hii ni kumbukumbu kutoka ${facilityName}: mtoto ${item.first_name} anatarajiwa kliniki ${dateSw(item.due)}. Tafadhali kuja na kadi ya kliniki.`
      : `Habari ${name}, hii ni kumbukumbu kutoka ${facilityName}: tarehe yako ya kliniki ni ${dateSw(item.due)}. Tafadhali kuja na kadi yako.`;
  }
  return forChild
    ? `Hello ${name}, this is a reminder from ${facilityName}: ${item.first_name}'s next clinic visit is on ${formatDate(item.due, true)}. Please bring the clinic card.`
    : `Hello ${name}, this is a reminder from ${facilityName}: your next clinic visit is on ${formatDate(item.due, true)}. Please bring your card.`;
}

export async function smsAvailable() {
  return SMS.isAvailableAsync();
}

/** Opens the SMS app with the message filled in, then records the result. */
export async function sendReminder(
  db: SQLiteDatabase,
  item: DueItem,
  facilityName: string,
  lang: SmsLanguage,
  user: { id: string; name: string } | null,
) {
  if (!item.phone) throw new Error('This patient has no phone number.');
  if (!item.sms_consent) throw new Error('This patient has not agreed to SMS reminders.');
  const { result } = await SMS.sendSMSAsync([item.phone], reminderText(item, facilityName, lang));
  // Android cannot tell us whether the user pressed send, so 'unknown' is logged as sent.
  const status = result === 'cancelled' ? 'cancelled' : 'sent';
  await db.runAsync(
    `INSERT INTO sms_log (patient_id, phone, due_date, type, status, sent_by, sent_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    item.patient_id,
    item.phone,
    item.due,
    item.type,
    status,
    user?.name ?? null,
    new Date().toISOString(),
  );
  if (status === 'sent') await audit(db, user?.id ?? null, 'send_reminder', item.patient_id);
  return status;
}
