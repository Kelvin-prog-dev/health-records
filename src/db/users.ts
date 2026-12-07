import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { facilityIdFromMfl, getMeta, setMeta } from './device';

export type Role = 'admin' | 'clinician' | 'clerk';

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Facility in-charge',
  clinician: 'Nurse / clinical officer',
  clerk: 'Records clerk',
};

export const ROLE_HINTS: Record<Role, string> = {
  admin: 'Everything, plus adding staff and changing settings',
  clinician: 'Register patients, record visits, send reminders',
  clerk: 'Register patients, send reminders, export reports. Cannot record clinical visits',
};

export interface User {
  id: string;
  name: string;
  role: Role;
  active: number;
  created_at: string;
}

export const can = {
  recordVisits: (u: User | null) => u?.role === 'admin' || u?.role === 'clinician',
  manageStaff: (u: User | null) => u?.role === 'admin',
  viewClinicalNotes: (u: User | null) => u?.role === 'admin' || u?.role === 'clinician',
};

/** PIN rules: 4–6 digits, not all the same digit, not a simple run like 1234. */
export function pinProblem(pin: string): string | null {
  if (!/^\d{4,6}$/.test(pin)) return 'Use 4 to 6 digits.';
  if (/^(\d)\1+$/.test(pin)) return 'Avoid repeating one digit.';
  if ('0123456789'.includes(pin) || '9876543210'.includes(pin)) return 'Avoid simple runs like 1234.';
  return null;
}

async function hashPin(pin: string, salt: string) {
  // Repeated hashing slows down guessing if a phone is stolen (kept low for slow phones).
  let h = `${salt}:${pin}`;
  for (let i = 0; i < 200; i++) {
    h = await digestStringAsync(CryptoDigestAlgorithm.SHA256, `${salt}:${h}`);
  }
  return h;
}

export async function listUsers(db: SQLiteDatabase, includeInactive = false) {
  return db.getAllAsync<User>(
    `SELECT id, name, role, active, created_at FROM users ${includeInactive ? '' : 'WHERE active = 1'}
     ORDER BY active DESC, name`,
  );
}

export async function createUser(db: SQLiteDatabase, name: string, role: Role, pin: string) {
  const id = randomUUID();
  const salt = randomUUID();
  await db.runAsync(
    'INSERT INTO users (id, name, role, pin_hash, salt, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
    id,
    name.trim(),
    role,
    await hashPin(pin, salt),
    salt,
    new Date().toISOString(),
  );
  return id;
}

export async function updateUser(db: SQLiteDatabase, id: string, changes: { role?: Role; active?: boolean; pin?: string }) {
  if (changes.role) await db.runAsync('UPDATE users SET role = ? WHERE id = ?', changes.role, id);
  if (changes.active !== undefined) await db.runAsync('UPDATE users SET active = ? WHERE id = ?', changes.active ? 1 : 0, id);
  if (changes.pin) {
    const salt = randomUUID();
    await db.runAsync('UPDATE users SET pin_hash = ?, salt = ? WHERE id = ?', await hashPin(changes.pin, salt), salt, id);
  }
}

export async function verifyPin(db: SQLiteDatabase, userId: string, pin: string): Promise<User | null> {
  const row = await db.getFirstAsync<User & { pin_hash: string; salt: string }>(
    'SELECT * FROM users WHERE id = ? AND active = 1',
    userId,
  );
  if (!row) return null;
  if ((await hashPin(pin, row.salt)) !== row.pin_hash) return null;
  return { id: row.id, name: row.name, role: row.role, active: row.active, created_at: row.created_at };
}

export async function countActiveAdmins(db: SQLiteDatabase) {
  const r = await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1");
  return r?.n ?? 0;
}

/**
 * First-run setup: saves the facility and creates the in-charge account.
 * Records made before setup (test data) are moved to this facility and queued for upload.
 */
export async function setupFacility(
  db: SQLiteDatabase,
  input: { facilityName: string; mflCode: string; adminName: string; pin: string },
) {
  const facilityId = facilityIdFromMfl(input.mflCode);
  const userId = randomUUID();
  const salt = randomUUID();
  const pinHash = await hashPin(input.pin, salt); // slow step done before the transaction
  // One transaction: either the facility and the account are both saved, or neither is.
  await db.withExclusiveTransactionAsync(async (tx) => {
    // Accounts left over from an earlier setup attempt that did not finish.
    await tx.runAsync('DELETE FROM users');
    await tx.runAsync(
      "INSERT INTO users (id, name, role, pin_hash, salt, active, created_at) VALUES (?, ?, 'admin', ?, ?, 1, ?)",
      userId,
      input.adminName.trim(),
      pinHash,
      salt,
      new Date().toISOString(),
    );
    await setMeta(tx, 'facility_id', facilityId);
    await setMeta(tx, 'facility_name', input.facilityName.trim());
    await setMeta(tx, 'facility_mfl', input.mflCode.trim());
    const now = new Date().toISOString();
    const moved = await tx.getAllAsync<{ id: string }>('SELECT id FROM patients WHERE facility_id != ?', facilityId);
    await tx.runAsync('UPDATE patients SET facility_id = ? WHERE facility_id != ?', facilityId, facilityId);
    for (const p of moved) {
      await tx.runAsync("INSERT INTO outbox (collection, record_id, created_at) VALUES ('patients', ?, ?)", p.id, now);
    }
    const movedEnc = await tx.getAllAsync<{ id: string }>('SELECT id FROM encounters WHERE facility_id != ?', facilityId);
    await tx.runAsync('UPDATE encounters SET facility_id = ? WHERE facility_id != ?', facilityId, facilityId);
    for (const e of movedEnc) {
      await tx.runAsync("INSERT INTO outbox (collection, record_id, created_at) VALUES ('encounters', ?, ?)", e.id, now);
    }
    // Start pulling this facility's data from the beginning.
    await tx.runAsync("DELETE FROM meta WHERE key = 'last_pull_ms'");
  });
  return userId;
}

export const isSetUp = async (db: SQLiteDatabase) => Boolean(await getMeta(db, 'facility_id'));
