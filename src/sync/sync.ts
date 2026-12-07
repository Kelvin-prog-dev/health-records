import type { SQLiteDatabase } from 'expo-sqlite';
import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';

import { getMeta, requireFacilityId, setMeta } from '@/db/device';
import { PATIENT_FIELDS, type Patient } from '@/db/patients';

import { ensureSignedIn, getFirebase } from './firebase';
import { observeHlc } from './hlc';
import { mergeRecords, type MergeableRecord } from './merge';

/**
 * Sync protocol
 *  1. PUSH: send every outbox entry to Firestore.
 *       - encounters are append-only -> just write them (same id twice = same doc, harmless)
 *       - patients are merged field-by-field inside a Firestore transaction
 *  2. PULL: fetch everything changed on the server since the last pull and merge it locally.
 *
 * Firestore layout:  facilities/{facilityId}/patients/{id}
 *                    facilities/{facilityId}/encounters/{id}
 */

export interface SyncResult {
  pushed: number;
  pulled: number;
  conflicts: number;
}

/** Pull a little earlier than the last pull, to cover clock skew between server writes. */
const PULL_OVERLAP_MS = 60_000;

let running: Promise<SyncResult> | null = null;

/** Run one sync. If a sync is already running, wait for that one instead of starting another. */
export function syncNow(db: SQLiteDatabase): Promise<SyncResult> {
  running ??= doSync(db).finally(() => {
    running = null;
  });
  return running;
}

async function doSync(db: SQLiteDatabase): Promise<SyncResult> {
  await ensureSignedIn();
  const result: SyncResult = { pushed: 0, pulled: 0, conflicts: 0 };
  await push(db, result);
  await pull(db, result);
  await setMeta(db, 'last_sync_at', new Date().toISOString());
  return result;
}

type PatientDoc = Omit<Patient, 'field_hlc'> & MergeableRecord;

function rowToDoc(p: Patient): PatientDoc {
  return { ...p, field_hlc: JSON.parse(p.field_hlc) };
}

async function savePatientLocally(db: SQLiteDatabase, p: PatientDoc) {
  await db.runAsync(
    `INSERT INTO patients (id, facility_id, first_name, last_name, sex, birth_date, dob_estimated, phone, village,
       caregiver_name, sms_consent, field_hlc, hlc, device_id, deleted, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       first_name = excluded.first_name, last_name = excluded.last_name, sex = excluded.sex,
       birth_date = excluded.birth_date, dob_estimated = excluded.dob_estimated, phone = excluded.phone,
       village = excluded.village, caregiver_name = excluded.caregiver_name,
       sms_consent = excluded.sms_consent, field_hlc = excluded.field_hlc, hlc = excluded.hlc,
       device_id = excluded.device_id, deleted = excluded.deleted,
       created_at = COALESCE(patients.created_at, excluded.created_at)`,
    p.id,
    p.facility_id,
    p.first_name,
    p.last_name,
    p.sex,
    p.birth_date ?? null,
    Number(p.dob_estimated ?? 0),
    p.phone ?? null,
    p.village ?? null,
    p.caregiver_name ?? null,
    Number(p.sms_consent ?? 0),
    JSON.stringify(p.field_hlc),
    p.hlc,
    p.device_id,
    Number(p.deleted ?? 0),
    p.created_at ?? null,
  );
}

async function push(db: SQLiteDatabase, result: SyncResult) {
  const { db: fs } = getFirebase()!;
  const entries = await db.getAllAsync<{ seq: number; collection: string; record_id: string }>(
    'SELECT seq, collection, record_id FROM outbox ORDER BY seq LIMIT 500',
  );

  const pushedPatients = new Set<string>();

  for (const entry of entries) {
    if (entry.collection === 'patients' && pushedPatients.has(entry.record_id)) continue;
    if (entry.collection === 'encounters') {
      const row = await db.getFirstAsync<Record<string, unknown>>(
        'SELECT * FROM encounters WHERE id = ?',
        entry.record_id,
      );
      if (row) {
        const ref = doc(fs, 'facilities', String(row.facility_id), 'encounters', entry.record_id);
        await setDoc(ref, { ...row, updatedAt: serverTimestamp() });
      }
    } else if (entry.collection === 'patients') {
      const row = await db.getFirstAsync<Patient>('SELECT * FROM patients WHERE id = ?', entry.record_id);
      // All queued edits of this patient are pushed together; the earliest "before" value per field is the base.
      const queued = await db.getAllAsync<{ seq: number; base: string | null }>(
        'SELECT seq, base FROM outbox WHERE record_id = ? ORDER BY seq',
        entry.record_id,
      );
      const base: Record<string, unknown> = {};
      for (const q of queued) {
        for (const [f, v] of Object.entries(q.base ? (JSON.parse(q.base) as Record<string, unknown>) : {})) {
          if (!(f in base)) base[f] = v;
        }
      }
      if (row) {
        const local = rowToDoc(row);
        const ref = doc(fs, 'facilities', local.facility_id, 'patients', local.id);
        const { merged, conflicts } = await runTransaction(fs, async (tx) => {
          const snap = await tx.get(ref);
          const remote = snap.exists() ? (snap.data() as PatientDoc) : null;
          const out = mergeRecords(local, remote, PATIENT_FIELDS, base);
          tx.set(ref, { ...out.merged, updatedAt: serverTimestamp() });
          return out;
        });
        // The server may have had newer values for some fields: keep the merged result locally too.
        await db.withExclusiveTransactionAsync(async (tx) => {
          // Re-read: if the nurse edited this patient during the upload, keep the newer fields.
          const now = await tx.getFirstAsync<Patient>('SELECT * FROM patients WHERE id = ?', local.id);
          await savePatientLocally(tx, now ? mergeRecords(rowToDoc(now), merged, PATIENT_FIELDS).merged : merged);
          for (const c of conflicts) {
            await tx.runAsync(
              `INSERT INTO conflicts (collection, record_id, field, kept_value, lost_value, detected_at)
               VALUES ('patients', ?, ?, ?, ?, ?)`,
              local.id,
              c.field,
              JSON.stringify(c.kept),
              JSON.stringify(c.lost),
              new Date().toISOString(),
            );
          }
          // Only remove entries we actually pushed; an edit made during the upload stays queued.
          for (const q of queued) await tx.runAsync('DELETE FROM outbox WHERE seq = ?', q.seq);
        });
        result.conflicts += conflicts.length;
        result.pushed += queued.length;
      } else {
        for (const q of queued) await db.runAsync('DELETE FROM outbox WHERE seq = ?', q.seq);
      }
      pushedPatients.add(entry.record_id);
      continue;
    }
    await db.runAsync('DELETE FROM outbox WHERE seq = ?', entry.seq);
    result.pushed += 1;
  }
}

async function pull(db: SQLiteDatabase, result: SyncResult) {
  const { db: fs } = getFirebase()!;
  const facilityId = await requireFacilityId(db);
  const since = Number((await getMeta(db, 'last_pull_ms')) ?? 0);
  const from = Timestamp.fromMillis(Math.max(0, since - PULL_OVERLAP_MS));
  let newest = since;

  for (const name of ['patients', 'encounters'] as const) {
    const snap = await getDocs(
      query(
        collection(fs, 'facilities', facilityId, name),
        where('updatedAt', '>', from),
        orderBy('updatedAt'),
      ),
    );

    for (const d of snap.docs) {
      const { updatedAt, ...data } = d.data() as Record<string, unknown> & { updatedAt?: Timestamp };
      if (updatedAt) newest = Math.max(newest, updatedAt.toMillis());
      if (typeof data.hlc === 'string') observeHlc(data.hlc);

      if (name === 'encounters') {
        // Append-only: insert if we don't have it yet.
        await db.runAsync(
          `INSERT OR IGNORE INTO encounters
             (id, facility_id, patient_id, type, date, data, next_due, hlc, device_id, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          String(data.id),
          String(data.facility_id),
          String(data.patient_id),
          String(data.type),
          String(data.date),
          String(data.data),
          (data.next_due as string | null) ?? null,
          String(data.hlc),
          String(data.device_id),
          (data.created_by as string | null) ?? null,
        );
      } else {
        const remote = data as unknown as PatientDoc;
        const row = await db.getFirstAsync<Patient>('SELECT * FROM patients WHERE id = ?', remote.id);
        // Local unpushed edits were already merged during push, so here we just take the merge result.
        const merged = row ? mergeRecords(rowToDoc(row), remote, PATIENT_FIELDS).merged : remote;
        await savePatientLocally(db, merged);
      }
      result.pulled += 1;
    }
  }

  await setMeta(db, 'last_pull_ms', String(newest));
}

export async function getSyncStatus(db: SQLiteDatabase) {
  const pending = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM outbox');
  const conflicts = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM conflicts WHERE resolved = 0');
  return {
    pending: pending?.n ?? 0,
    conflicts: conflicts?.n ?? 0,
    lastSyncAt: await getMeta(db, 'last_sync_at'),
  };
}
