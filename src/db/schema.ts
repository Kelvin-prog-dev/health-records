import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Local SQLite database = the PRIMARY copy of the data (offline-first).
 * Firebase is only a sync point between phones.
 *
 * Every syncable row carries:
 *  - id        UUID created on the phone (no server needed to create records)
 *  - hlc       hybrid logical clock of the last change (used for conflict resolution)
 *  - device_id phone that made the last change
 *  - deleted   tombstone flag (we never hard-delete, so deletes can sync too)
 */
export const MIGRATIONS: string[] = [
  // v1
  `
  CREATE TABLE IF NOT EXISTS meta (
    key   TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS patients (
    id          TEXT PRIMARY KEY NOT NULL,
    facility_id TEXT NOT NULL,
    first_name  TEXT NOT NULL,
    last_name   TEXT NOT NULL,
    sex         TEXT NOT NULL CHECK (sex IN ('F','M')),
    birth_date  TEXT,              -- YYYY-MM-DD
    phone       TEXT,
    village     TEXT,
    sms_consent INTEGER NOT NULL DEFAULT 0,
    field_hlc   TEXT NOT NULL,     -- JSON {field: hlc} for per-field last-writer-wins
    hlc         TEXT NOT NULL,
    device_id   TEXT NOT NULL,
    deleted     INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_patients_name ON patients (last_name, first_name);

  -- Append-only clinical events: OPD visit, immunization, ANC, TB follow-up.
  -- Created once, never overwritten, so they can never conflict.
  CREATE TABLE IF NOT EXISTS encounters (
    id          TEXT PRIMARY KEY NOT NULL,
    facility_id TEXT NOT NULL,
    patient_id  TEXT NOT NULL REFERENCES patients(id),
    type        TEXT NOT NULL CHECK (type IN ('opd','immunization','anc','tb')),
    date        TEXT NOT NULL,     -- YYYY-MM-DD
    data        TEXT NOT NULL,     -- JSON payload specific to the type
    next_due    TEXT,              -- YYYY-MM-DD, feeds the due-list and SMS
    hlc         TEXT NOT NULL,
    device_id   TEXT NOT NULL,
    created_by  TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_encounters_patient ON encounters (patient_id, date);
  CREATE INDEX IF NOT EXISTS idx_encounters_due ON encounters (next_due);

  -- Changes waiting to be pushed to Firebase. Written in the same
  -- transaction as the data change, so nothing is ever forgotten.
  CREATE TABLE IF NOT EXISTS outbox (
    seq        INTEGER PRIMARY KEY AUTOINCREMENT,
    collection TEXT NOT NULL,      -- 'patients' | 'encounters'
    record_id  TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  -- Losing values from conflicts are kept here (no silent data loss).
  CREATE TABLE IF NOT EXISTS conflicts (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    collection  TEXT NOT NULL,
    record_id   TEXT NOT NULL,
    field       TEXT NOT NULL,
    kept_value  TEXT,
    lost_value  TEXT,
    detected_at TEXT NOT NULL
  );
  `,
  // v2: staff accounts, reminders, audit trail, extra patient fields
  `
  ALTER TABLE patients ADD COLUMN caregiver_name TEXT;
  ALTER TABLE patients ADD COLUMN dob_estimated INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE patients ADD COLUMN created_at TEXT;
  ALTER TABLE conflicts ADD COLUMN resolved INTEGER NOT NULL DEFAULT 0;

  -- Staff accounts live on this phone only. PINs are stored as salted SHA-256 hashes.
  CREATE TABLE IF NOT EXISTS users (
    id         TEXT PRIMARY KEY NOT NULL,
    name       TEXT NOT NULL,
    role       TEXT NOT NULL CHECK (role IN ('admin','clinician','clerk')),
    pin_hash   TEXT NOT NULL,
    salt       TEXT NOT NULL,
    active     INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sms_log (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id TEXT NOT NULL,
    phone      TEXT NOT NULL,
    due_date   TEXT NOT NULL,
    type       TEXT NOT NULL,
    status     TEXT NOT NULL,        -- 'sent' | 'cancelled' | 'unknown'
    sent_by    TEXT,
    sent_at    TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_sms_patient ON sms_log (patient_id, due_date);

  -- Who did what, for the Data Protection Act. Never edited or deleted by the app.
  CREATE TABLE IF NOT EXISTS audit_log (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id   TEXT,
    action    TEXT NOT NULL,         -- 'login' | 'view_patient' | 'create_patient' | ...
    record_id TEXT,
    at        TEXT NOT NULL
  );
  `,
];

/**
 * Columns added after a migration was first shipped. Phones that ran an early copy of
 * that migration may lack them, so they are checked and added on every start.
 */
export const REQUIRED_COLUMNS: { table: string; column: string; definition: string }[] = [
  // For edits: JSON {field: value before the edit}, used to tell real conflicts from plain updates.
  { table: 'outbox', column: 'base', definition: 'TEXT' },
];

async function ensureColumns(db: SQLiteDatabase) {
  for (const { table, column, definition } of REQUIRED_COLUMNS) {
    const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
    if (!cols.some((c) => c.name === column)) {
      await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  }
}

export async function migrate(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    const next = version + 1;
    // The version is bumped inside the same transaction, so a migration is never half-applied.
    await db.withTransactionAsync(async () => {
      await db.execAsync(`${MIGRATIONS[version]}
PRAGMA user_version = ${next};`);
    });
    version = next;
  }
  await ensureColumns(db);
}
