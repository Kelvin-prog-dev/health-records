import type { SQLiteDatabase } from 'expo-sqlite';

export type AuditAction =
  | 'login'
  | 'login_failed'
  | 'logout'
  | 'view_patient'
  | 'create_patient'
  | 'edit_patient'
  | 'create_encounter'
  | 'send_reminder'
  | 'export_report'
  | 'create_user'
  | 'update_user';

export async function audit(db: SQLiteDatabase, userId: string | null, action: AuditAction, recordId?: string) {
  await db.runAsync(
    'INSERT INTO audit_log (user_id, action, record_id, at) VALUES (?, ?, ?, ?)',
    userId,
    action,
    recordId ?? null,
    new Date().toISOString(),
  );
}
