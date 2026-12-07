import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { EncounterType, TbPhase } from '@/domain/schedules';
import { nextHlc } from '@/sync/hlc';

import { audit } from './audit';
import { getDeviceId, requireFacilityId } from './device';
import { addToOutbox } from './patients';

/** Type-specific details stored as JSON in encounters.data. */
export interface OpdData {
  complaint: string;
  temperature?: number | null;
  weight?: number | null;
  diagnosis?: string;
  treatment?: string;
}

export interface ImmunizationData {
  vaccines: string[];
  weight?: number | null;
  notes?: string;
}

export interface AncData {
  lmp?: string | null;
  contact: number;
  weight?: number | null;
  bp?: string;
  hb?: number | null;
  notes?: string;
  delivered?: boolean;
}

export interface TbData {
  phase: TbPhase;
  month: number;
  weight?: number | null;
  sputum?: string;
  adherence: 'good' | 'missed_doses';
  outcome: string;
  notes?: string;
}

export type EncounterData = OpdData | ImmunizationData | AncData | TbData;

export interface Encounter {
  id: string;
  facility_id: string;
  patient_id: string;
  type: EncounterType;
  date: string;
  data: string;
  next_due: string | null;
  hlc: string;
  device_id: string;
  created_by: string | null;
}

export const parseData = <T extends EncounterData>(e: Encounter) => JSON.parse(e.data) as T;

/** Encounters are append-only: they are created once and never edited. */
export async function createEncounter(
  db: SQLiteDatabase,
  input: { patientId: string; type: EncounterType; date: string; data: EncounterData; nextDue: string | null },
  user: { id: string; name: string } | null,
) {
  const [deviceId, facilityId] = await Promise.all([getDeviceId(db), requireFacilityId(db)]);
  const id = randomUUID();
  await db.withExclusiveTransactionAsync(async (tx) => {
    await tx.runAsync(
      `INSERT INTO encounters (id, facility_id, patient_id, type, date, data, next_due, hlc, device_id, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      facilityId,
      input.patientId,
      input.type,
      input.date,
      JSON.stringify(input.data),
      input.nextDue,
      nextHlc(deviceId),
      deviceId,
      user?.name ?? null,
    );
    await addToOutbox(tx, 'encounters', id);
    await audit(tx, user?.id ?? null, 'create_encounter', id);
  });
  return id;
}

export async function listEncounters(db: SQLiteDatabase, patientId: string) {
  return db.getAllAsync<Encounter>(
    'SELECT * FROM encounters WHERE patient_id = ? ORDER BY date DESC, hlc DESC',
    patientId,
  );
}

/** Every vaccine code this patient has received, across all visits. */
export async function vaccinesGiven(db: SQLiteDatabase, patientId: string) {
  const rows = await db.getAllAsync<Encounter>(
    "SELECT * FROM encounters WHERE patient_id = ? AND type = 'immunization'",
    patientId,
  );
  const given = new Map<string, string>();
  for (const r of rows) {
    for (const code of parseData<ImmunizationData>(r).vaccines) {
      const prev = given.get(code);
      if (!prev || r.date < prev) given.set(code, r.date);
    }
  }
  return given; // code -> date given
}

/** Latest encounter of a type, e.g. to carry the LMP or TB phase into the next visit form. */
export async function latestEncounter(db: SQLiteDatabase, patientId: string, type: EncounterType) {
  return db.getFirstAsync<Encounter>(
    'SELECT * FROM encounters WHERE patient_id = ? AND type = ? ORDER BY date DESC, hlc DESC LIMIT 1',
    patientId,
    type,
  );
}
