import type { SQLiteDatabase } from 'expo-sqlite';

import { addDays, today } from '@/domain/dates';
import type { EncounterType } from '@/domain/schedules';

export interface DueItem {
  patient_id: string;
  first_name: string;
  last_name: string;
  sex: string;
  birth_date: string | null;
  phone: string | null;
  sms_consent: number;
  caregiver_name: string | null;
  type: EncounterType;
  due: string;
  last_visit: string;
  reminded_at: string | null;
}

/**
 * The due-list: for every patient and programme, the most recent visit decides
 * the next due date. A later visit of the same programme replaces it, so a
 * patient who came back drops off the list automatically.
 */
export async function getDueItems(db: SQLiteDatabase, opts: { until?: string; patientId?: string } = {}) {
  const until = opts.until ?? addDays(today(), 7);
  return db.getAllAsync<DueItem>(
    `WITH latest AS (
       SELECT e.patient_id, e.type, e.date, e.next_due,
              ROW_NUMBER() OVER (PARTITION BY e.patient_id, e.type ORDER BY e.date DESC, e.hlc DESC) AS rn
       FROM encounters e
     )
     SELECT p.id AS patient_id, p.first_name, p.last_name, p.sex, p.birth_date, p.phone, p.sms_consent,
            p.caregiver_name, l.type, l.next_due AS due, l.date AS last_visit,
            (SELECT MAX(s.sent_at) FROM sms_log s
              WHERE s.patient_id = p.id AND s.due_date = l.next_due AND s.type = l.type AND s.status = 'sent') AS reminded_at
     FROM latest l
     JOIN patients p ON p.id = l.patient_id AND p.deleted = 0
     WHERE l.rn = 1 AND l.next_due IS NOT NULL AND l.next_due <= ?
       ${opts.patientId ? 'AND p.id = ?' : ''}
     ORDER BY l.next_due, p.last_name`,
    ...(opts.patientId ? [until, opts.patientId] : [until]),
  );
}

/** Upcoming/overdue appointments for one patient, any distance in the future. */
export const getPatientDue = (db: SQLiteDatabase, patientId: string) =>
  getDueItems(db, { until: '9999-12-31', patientId });
