import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

/** Used by the first test build before facility setup existed. */
export const LEGACY_FACILITY_ID = 'demo-dispensary';

export async function getMeta(db: SQLiteDatabase, key: string) {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', key);
  return row?.value ?? null;
}

export async function setMeta(db: SQLiteDatabase, key: string, value: string) {
  await db.runAsync(
    'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    value,
  );
}

/** Stable random id for this phone, created on first launch. */
export async function getDeviceId(db: SQLiteDatabase) {
  let id = await getMeta(db, 'device_id');
  if (!id) {
    id = randomUUID().slice(0, 8);
    await setMeta(db, 'device_id', id);
  }
  return id;
}

export interface Facility {
  id: string;
  name: string;
  mflCode: string;
}

export async function getFacility(db: SQLiteDatabase): Promise<Facility | null> {
  const [id, name, mflCode] = await Promise.all([
    getMeta(db, 'facility_id'),
    getMeta(db, 'facility_name'),
    getMeta(db, 'facility_mfl'),
  ]);
  return id && name ? { id, name, mflCode: mflCode ?? '' } : null;
}

export const facilityIdFromMfl = (mfl: string) => `mfl-${mfl.trim()}`;

export async function requireFacilityId(db: SQLiteDatabase) {
  return (await getMeta(db, 'facility_id')) ?? LEGACY_FACILITY_ID;
}

export type SmsLanguage = 'en' | 'sw';

export async function getSmsLanguage(db: SQLiteDatabase): Promise<SmsLanguage> {
  return ((await getMeta(db, 'sms_language')) as SmsLanguage | null) ?? 'en';
}
