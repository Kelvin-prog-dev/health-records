/** All clinical dates are stored as local calendar days: "YYYY-MM-DD". */
export type ISODate = string;

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISODate(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const today = () => toISODate(new Date());

export function addDays(s: ISODate, days: number): ISODate {
  const d = parseISODate(s);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function addMonths(s: ISODate, months: number): ISODate {
  const d = parseISODate(s);
  d.setMonth(d.getMonth() + months);
  return toISODate(d);
}

/** Whole days from a to b (b - a). */
export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / 86_400_000);
}

export const isValidISODate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && toISODate(parseISODate(s)) === s;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const monthShort = (s: ISODate) => MONTHS[parseISODate(s).getMonth()];
export const dayOfMonth = (s: ISODate) => parseISODate(s).getDate();

/** "Tue 12 Jan 2027" */
export function formatDate(s: ISODate | null | undefined, withWeekday = false) {
  if (!s) return '—';
  const d = parseISODate(s);
  const base = `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  return withWeekday ? `${DAYS[d.getDay()]} ${base}` : base;
}

/** "Today", "Tomorrow", "In 3 days", "2 days overdue" */
export function relativeDue(s: ISODate, ref: ISODate = today()) {
  const n = daysBetween(ref, s);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return '1 day overdue';
  if (n < 0) return `${-n} days overdue`;
  return `In ${n} days`;
}

/** Age shown the way clinicians write it: weeks for infants, months under 2, then years. */
export function formatAge(birth: ISODate | null | undefined, ref: ISODate = today()) {
  if (!birth) return 'Age unknown';
  const days = daysBetween(birth, ref);
  if (days < 0) return 'Age unknown';
  if (days < 7 * 8) return `${Math.floor(days / 7)} wk`;
  const ref_d = parseISODate(ref);
  const b = parseISODate(birth);
  let months = (ref_d.getFullYear() - b.getFullYear()) * 12 + ref_d.getMonth() - b.getMonth();
  if (ref_d.getDate() < b.getDate()) months -= 1;
  if (months < 24) return `${months} mo`;
  return `${Math.floor(months / 12)} yr`;
}

export function ageInYears(birth: ISODate | null | undefined, ref: ISODate = today()) {
  if (!birth) return null;
  return Math.floor(daysBetween(birth, ref) / 365.25);
}

/** "2027-01" -> { start: "2027-01-01", end: "2027-01-31", label: "January 2027" } */
export function monthRange(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  const start = new Date(y, m - 1, 1);
  const end = new Date(y, m, 0);
  const label = start.toLocaleString('en-GB', { month: 'long', year: 'numeric' });
  return { start: toISODate(start), end: toISODate(end), label };
}

export const currentMonth = () => today().slice(0, 7);

export function shiftMonth(ym: string, delta: number) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
