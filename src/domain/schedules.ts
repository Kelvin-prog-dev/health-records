import { addDays, daysBetween, type ISODate } from './dates';

/**
 * Clinical schedules used to suggest the next visit date.
 * The nurse can always change the suggested date before saving.
 */

export type EncounterType = 'opd' | 'immunization' | 'anc' | 'tb';

export const ENCOUNTER_LABELS: Record<EncounterType, string> = {
  opd: 'Outpatient visit',
  immunization: 'Immunization',
  anc: 'Antenatal visit',
  tb: 'TB follow-up',
};

export const PROGRAMME_LABELS: Record<EncounterType, string> = {
  opd: 'Outpatient review',
  immunization: 'Immunization',
  anc: 'Antenatal care',
  tb: 'TB treatment',
};

// ---------------------------------------------------------------- Immunization (KEPI)

export interface Vaccine {
  code: string;
  name: string;
  /** Age in days at which the dose is due. */
  ageDays: number;
  /** Shown as the schedule group. */
  group: string;
}

/** Kenya Expanded Programme on Immunization, routine schedule. */
export const VACCINES: Vaccine[] = [
  { code: 'BCG', name: 'BCG', ageDays: 0, group: 'At birth' },
  { code: 'OPV0', name: 'OPV 0 (birth polio)', ageDays: 0, group: 'At birth' },
  { code: 'OPV1', name: 'OPV 1', ageDays: 42, group: '6 weeks' },
  { code: 'PENTA1', name: 'Pentavalent 1', ageDays: 42, group: '6 weeks' },
  { code: 'PCV1', name: 'PCV 1', ageDays: 42, group: '6 weeks' },
  { code: 'ROTA1', name: 'Rotavirus 1', ageDays: 42, group: '6 weeks' },
  { code: 'OPV2', name: 'OPV 2', ageDays: 70, group: '10 weeks' },
  { code: 'PENTA2', name: 'Pentavalent 2', ageDays: 70, group: '10 weeks' },
  { code: 'PCV2', name: 'PCV 2', ageDays: 70, group: '10 weeks' },
  { code: 'ROTA2', name: 'Rotavirus 2', ageDays: 70, group: '10 weeks' },
  { code: 'OPV3', name: 'OPV 3', ageDays: 98, group: '14 weeks' },
  { code: 'PENTA3', name: 'Pentavalent 3', ageDays: 98, group: '14 weeks' },
  { code: 'PCV3', name: 'PCV 3', ageDays: 98, group: '14 weeks' },
  { code: 'IPV', name: 'IPV', ageDays: 98, group: '14 weeks' },
  { code: 'VITA1', name: 'Vitamin A (100,000 IU)', ageDays: 183, group: '6 months' },
  { code: 'MR1', name: 'Measles-Rubella 1', ageDays: 274, group: '9 months' },
  { code: 'YF', name: 'Yellow fever (selected counties)', ageDays: 274, group: '9 months' },
  { code: 'MR2', name: 'Measles-Rubella 2', ageDays: 548, group: '18 months' },
];

/** Minimum gap between visits for the next antigens (WHO: 4 weeks). */
const MIN_DOSE_INTERVAL_DAYS = 28;

/**
 * Next immunization date for a child, given every vaccine already received.
 * Returns null when the routine schedule is complete.
 * `ignore` lists optional antigens that should not hold the schedule open (e.g. YF outside endemic counties).
 */
export function nextImmunizationDue(
  birth: ISODate | null,
  given: Set<string>,
  visitDate: ISODate,
  ignore: string[] = ['YF'],
): { due: ISODate; vaccines: Vaccine[] } | null {
  const pending = VACCINES.filter((v) => !given.has(v.code) && !ignore.includes(v.code));
  if (pending.length === 0) return null;
  const firstAge = Math.min(...pending.map((v) => v.ageDays));
  const group = pending.filter((v) => v.ageDays === firstAge);
  const byAge = birth ? addDays(birth, firstAge) : visitDate;
  const byInterval = addDays(visitDate, MIN_DOSE_INTERVAL_DAYS);
  // Overdue antigens can be given at the next visit, but not sooner than 4 weeks after today's doses.
  const due = daysBetween(byAge, byInterval) > 0 ? byInterval : byAge;
  return { due, vaccines: group };
}

/** Vaccines a child of this age should already have had (used to highlight missed doses). */
export function vaccinesDueByAge(birth: ISODate | null, on: ISODate) {
  if (!birth) return [];
  const age = daysBetween(birth, on);
  return VACCINES.filter((v) => v.ageDays <= age);
}

// ---------------------------------------------------------------- Antenatal care (WHO 2016, 8 contacts)

export const ANC_CONTACT_WEEKS = [12, 20, 26, 30, 34, 36, 38, 40];

export function gestationWeeks(lmp: ISODate, on: ISODate) {
  return Math.floor(daysBetween(lmp, on) / 7);
}

export const eddFromLmp = (lmp: ISODate) => addDays(lmp, 280);

/** Next ANC contact after this visit, or null if past 40 weeks. */
export function nextAncDue(lmp: ISODate | null, visitDate: ISODate): ISODate | null {
  if (!lmp) return addDays(visitDate, 28);
  const ga = gestationWeeks(lmp, visitDate);
  const next = ANC_CONTACT_WEEKS.find((w) => w > ga);
  if (next == null) return null;
  const due = addDays(lmp, next * 7);
  // Never suggest a visit sooner than one week away.
  return daysBetween(visitDate, due) < 7 ? addDays(visitDate, 7) : due;
}

// ---------------------------------------------------------------- TB

export type TbPhase = 'intensive' | 'continuation';

/** Drug collection: every 2 weeks in the intensive phase, monthly in continuation. */
export const nextTbDue = (phase: TbPhase, visitDate: ISODate) =>
  addDays(visitDate, phase === 'intensive' ? 14 : 28);

export const TB_OUTCOMES = ['Still on treatment', 'Cured', 'Treatment completed', 'Transferred out', 'Lost to follow-up', 'Died'] as const;
