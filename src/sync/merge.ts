import { compareHlc, type Hlc } from './hlc';

/**
 * Pure merge logic (no database, no network) so it is easy to unit-test.
 *
 * Patients: each field is merged on its own. The value with the newer HLC wins.
 * Two devices editing DIFFERENT fields of the same patient never lose anything.
 *
 * A conflict is reported only when this phone edited a field (it is in `base`,
 * which holds the value the field had before the edit) AND another phone changed
 * the same field to something else in the meantime. The losing value is returned
 * so it can be stored and reviewed instead of silently disappearing.
 */
export interface MergeableRecord {
  [field: string]: unknown;
  field_hlc: Record<string, Hlc>;
}

export interface FieldConflict {
  field: string;
  kept: unknown;
  lost: unknown;
}

const same = (a: unknown, b: unknown) => (a ?? null) === (b ?? null);

export function mergeRecords<T extends MergeableRecord>(
  local: T,
  remote: T | null | undefined,
  fields: readonly string[],
  base?: Record<string, unknown>,
): { merged: T; conflicts: FieldConflict[] } {
  if (!remote) return { merged: local, conflicts: [] };

  const merged = { ...local, field_hlc: { ...local.field_hlc } } as T;
  const conflicts: FieldConflict[] = [];

  for (const field of fields) {
    const lh = local.field_hlc[field] ?? '';
    const rh = remote.field_hlc[field] ?? '';
    const lv = local[field] ?? null;
    const rv = remote[field] ?? null;
    const remoteWins = compareHlc(lh, rh) < 0;

    if (remoteWins) {
      (merged as Record<string, unknown>)[field] = rv;
      merged.field_hlc[field] = rh;
    }

    const editedHere = base !== undefined && field in base;
    const changedElsewhere = editedHere && !same(rv, base![field]);
    if (changedElsewhere && !same(lv, rv)) {
      conflicts.push(remoteWins ? { field, kept: rv, lost: lv } : { field, kept: lv, lost: rv });
    }
  }

  // Record-level hlc = newest field hlc
  const newest = Object.values(merged.field_hlc).sort().at(-1);
  if (newest) (merged as Record<string, unknown>).hlc = newest;

  return { merged, conflicts };
}
