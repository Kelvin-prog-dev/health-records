import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { nextHlc } from '@/sync/hlc';

import { audit } from './audit';
import { getDeviceId, requireFacilityId } from './device';

export type Sex = 'F' | 'M';

export interface PatientInput {
  first_name: string;
  last_name: string;
  sex: Sex;
  birth_date: string | null;
  dob_estimated: boolean;
  phone: string | null;
  village: string | null;
  caregiver_name: string | null;
  sms_consent: boolean;
}

export interface Patient {
  id: string;
  facility_id: string;
  first_name: string;
  last_name: string;
  sex: Sex;
  birth_date: string | null;
  dob_estimated: number;
  phone: string | null;
  village: string | null;
  caregiver_name: string | null;
  sms_consent: number;
  field_hlc: string;
  hlc: string;
  device_id: string;
  deleted: number;
  created_at: string | null;
}

/** Fields merged one-by-one during sync (last writer wins per field). */
export const PATIENT_FIELDS = [
  'first_name',
  'last_name',
  'sex',
  'birth_date',
  'dob_estimated',
  'phone',
  'village',
  'caregiver_name',
  'sms_consent',
  'deleted',
] as const;

type PatientField = (typeof PATIENT_FIELDS)[number];

/** Short code printed on the patient's card, from the UUID (e.g. "7F3A-91C2"). */
export const cardNumber = (id: string) => id.replace(/-/g, '').slice(0, 8).toUpperCase().replace(/(.{4})/, '$1-');

export const fullName = (p: Pick<Patient, 'first_name' | 'last_name'>) => `${p.first_name} ${p.last_name}`;

/** Kenyan mobile numbers: accepts 07.., 01.., +2547.., 2547.. and stores +254 format. */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, '');
  if (!digits) return null;
  const m = digits.match(/^(?:\+?254|0)?([71]\d{8})$/);
  return m ? `+254${m[1]}` : null;
}

export const displayPhone = (p: string | null) => (p ? p.replace(/^\+254/, '0').replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3') : null);

/** Queue a record for upload. `base` holds the edited fields' values before the edit. */
export async function addToOutbox(db: SQLiteDatabase, collection: string, recordId: string, base?: Record<string, unknown>) {
  await db.runAsync(
    'INSERT INTO outbox (collection, record_id, created_at, base) VALUES (?, ?, ?, ?)',
    collection,
    recordId,
    new Date().toISOString(),
    base ? JSON.stringify(base) : null,
  );
}

function clean(input: PatientInput): Record<PatientField, string | number | null> {
  return {
    first_name: input.first_name.trim(),
    last_name: input.last_name.trim(),
    sex: input.sex,
    birth_date: input.birth_date || null,
    dob_estimated: input.dob_estimated ? 1 : 0,
    phone: input.phone || null,
    village: input.village?.trim() || null,
    caregiver_name: input.caregiver_name?.trim() || null,
    sms_consent: input.sms_consent && input.phone ? 1 : 0,
    deleted: 0,
  };
}

export async function createPatient(db: SQLiteDatabase, input: PatientInput, userId: string | null) {
  const [deviceId, facilityId] = await Promise.all([getDeviceId(db), requireFacilityId(db)]);
  const hlc = nextHlc(deviceId);
  const id = randomUUID();
  const v = clean(input);
  const fieldHlc = Object.fromEntries(PATIENT_FIELDS.map((f) => [f, hlc]));

  await db.withExclusiveTransactionAsync(async (tx) => {
    await tx.runAsync(
      `INSERT INTO patients (id, facility_id, first_name, last_name, sex, birth_date, dob_estimated, phone,
         village, caregiver_name, sms_consent, field_hlc, hlc, device_id, deleted, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      id,
      facilityId,
      v.first_name,
      v.last_name,
      v.sex,
      v.birth_date,
      v.dob_estimated,
      v.phone,
      v.village,
      v.caregiver_name,
      v.sms_consent,
      JSON.stringify(fieldHlc),
      hlc,
      deviceId,
      new Date().toISOString(),
    );
    await addToOutbox(tx, 'patients', id);
    await audit(tx, userId, 'create_patient', id);
  });
  return id;
}

/** Only changed fields get a new clock value, so edits on two phones to different fields both survive. */
export async function updatePatient(db: SQLiteDatabase, id: string, input: PatientInput, userId: string | null) {
  const current = await getPatient(db, id);
  if (!current) throw new Error('Patient not found');
  const deviceId = await getDeviceId(db);
  const hlc = nextHlc(deviceId);
  const v = clean(input);
  const fieldHlc: Record<string, string> = JSON.parse(current.field_hlc);
  const changed = PATIENT_FIELDS.filter((f) => f !== 'deleted' && (current[f] ?? null) !== v[f]);
  if (changed.length === 0) return;
  for (const f of changed) fieldHlc[f] = hlc;

  await db.withExclusiveTransactionAsync(async (tx) => {
    await tx.runAsync(
      `UPDATE patients SET ${changed.map((f) => `${f} = ?`).join(', ')}, field_hlc = ?, hlc = ?, device_id = ? WHERE id = ?`,
      ...changed.map((f) => v[f]),
      JSON.stringify(fieldHlc),
      hlc,
      deviceId,
      id,
    );
    await addToOutbox(tx, 'patients', id, Object.fromEntries(changed.map((f) => [f, current[f] ?? null])));
    await audit(tx, userId, 'edit_patient', id);
  });
}

export async function getPatient(db: SQLiteDatabase, id: string) {
  return db.getFirstAsync<Patient>('SELECT * FROM patients WHERE id = ?', id);
}

export async function listPatients(db: SQLiteDatabase, search = '', limit = 100) {
  const words = search.trim().split(/\s+/).filter(Boolean);
  const phone = normalizePhone(search);
  const where: string[] = ['deleted = 0'];
  const args: string[] = [];
  for (const w of words) {
    where.push('(first_name LIKE ? OR last_name LIKE ? OR caregiver_name LIKE ? OR phone LIKE ? OR village LIKE ? OR id LIKE ?)');
    const like = `%${w}%`;
    const idLike = `${w.replace(/-/g, '').toLowerCase().slice(0, 4)}%`;
    // Phones are stored as +2547..., so "0712" should match "+254712...".
    const phoneLike = phone ? `%${phone.slice(-9)}%` : /^0\d+$/.test(w) ? `%${w.slice(1)}%` : like;
    args.push(like, like, like, phoneLike, like, idLike);
  }
  return db.getAllAsync<Patient>(
    `SELECT * FROM patients WHERE ${where.join(' AND ')}
     ORDER BY ${words.length ? 'last_name, first_name' : 'COALESCE(created_at, hlc) DESC'}
     LIMIT ${limit}`,
    ...args,
  );
}

export async function countPatients(db: SQLiteDatabase) {
  const r = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM patients WHERE deleted = 0');
  return r?.n ?? 0;
}

/** Possible duplicates: same name (either order), or same phone + same first name. */
export async function findDuplicates(db: SQLiteDatabase, input: PatientInput, excludeId?: string) {
  const f = input.first_name.trim();
  const l = input.last_name.trim();
  return db.getAllAsync<Patient>(
    `SELECT * FROM patients
     WHERE deleted = 0 AND id != ? AND (
       (first_name = ? COLLATE NOCASE AND last_name = ? COLLATE NOCASE) OR
       (first_name = ? COLLATE NOCASE AND last_name = ? COLLATE NOCASE) OR
       (phone IS NOT NULL AND phone = ? AND first_name = ? COLLATE NOCASE)
     ) LIMIT 5`,
    excludeId ?? '',
    f,
    l,
    l,
    f,
    input.phone ?? '',
    f,
  );
}
