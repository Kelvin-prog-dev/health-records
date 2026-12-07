import type { SQLiteDatabase } from 'expo-sqlite';

import { daysBetween, monthRange, today } from '@/domain/dates';
import { VACCINES } from '@/domain/schedules';

import type { AncData, Encounter, ImmunizationData, TbData } from './encounters';

export interface ReportRow {
  label: string;
  value: number;
  /** Optional breakdown shown in smaller text, e.g. "F 12 · M 9" */
  detail?: string;
}

export interface ReportSection {
  title: string;
  rows: ReportRow[];
}

interface Row extends Encounter {
  sex: string;
  birth_date: string | null;
}

const under5 = (birth: string | null, on: string) => birth != null && daysBetween(birth, on) < 5 * 365.25;

/**
 * Monthly summary, grouped the way the MOH summary forms are filled:
 * outpatient attendance split by under/over 5 (MOH 705A/B), immunization by
 * antigen (MOH 710), ANC first vs. re-visits (MOH 711) and TB follow-ups.
 */
export async function monthlySummary(db: SQLiteDatabase, ym: string): Promise<ReportSection[]> {
  const { start, end } = monthRange(ym);
  const rows = await db.getAllAsync<Row>(
    `SELECT e.*, p.sex, p.birth_date FROM encounters e JOIN patients p ON p.id = e.patient_id
     WHERE e.date BETWEEN ? AND ? AND p.deleted = 0`,
    start,
    end,
  );
  const newPatients = await db.getAllAsync<{ sex: string }>(
    `SELECT sex FROM patients WHERE deleted = 0 AND substr(COALESCE(created_at, ''), 1, 7) = ?`,
    ym,
  );
  const sms = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM sms_log WHERE status = 'sent' AND substr(sent_at, 1, 7) = ?`,
    ym,
  );

  const bySex = (list: { sex: string }[]) => {
    const f = list.filter((r) => r.sex === 'F').length;
    return { value: list.length, detail: `F ${f} · M ${list.length - f}` };
  };

  const opd = rows.filter((r) => r.type === 'opd');
  const imm = rows.filter((r) => r.type === 'immunization');
  const anc = rows.filter((r) => r.type === 'anc');
  const tb = rows.filter((r) => r.type === 'tb');

  const antigenCounts = new Map<string, number>();
  for (const r of imm) {
    for (const code of (JSON.parse(r.data) as ImmunizationData).vaccines) {
      antigenCounts.set(code, (antigenCounts.get(code) ?? 0) + 1);
    }
  }

  const ancData = anc.map((r) => JSON.parse(r.data) as AncData);
  const tbData = tb.map((r) => JSON.parse(r.data) as TbData);

  return [
    {
      title: 'Registration',
      rows: [
        { label: 'New patients registered', ...bySex(newPatients) },
        { label: 'SMS reminders sent', value: sms?.n ?? 0 },
      ],
    },
    {
      title: 'Outpatient (MOH 705)',
      rows: [
        { label: 'Under 5 years', ...bySex(opd.filter((r) => under5(r.birth_date, r.date))) },
        { label: '5 years and over', ...bySex(opd.filter((r) => !under5(r.birth_date, r.date))) },
        { label: 'Total outpatient visits', ...bySex(opd) },
      ],
    },
    {
      title: 'Immunization (MOH 710)',
      rows: [
        { label: 'Immunization visits', ...bySex(imm) },
        ...VACCINES.filter((v) => antigenCounts.has(v.code)).map((v) => ({
          label: v.name,
          value: antigenCounts.get(v.code) ?? 0,
        })),
      ],
    },
    {
      title: 'Antenatal care (MOH 711)',
      rows: [
        { label: 'First ANC visits', value: ancData.filter((d) => d.contact === 1).length },
        { label: 'ANC re-visits', value: ancData.filter((d) => d.contact > 1).length },
        { label: 'Women with 4th ANC visit', value: ancData.filter((d) => d.contact === 4).length },
        { label: 'Deliveries recorded', value: ancData.filter((d) => d.delivered).length },
      ],
    },
    {
      title: 'TB follow-up',
      rows: [
        { label: 'TB follow-up visits', ...bySex(tb) },
        { label: 'Intensive phase', value: tbData.filter((d) => d.phase === 'intensive').length },
        { label: 'Continuation phase', value: tbData.filter((d) => d.phase === 'continuation').length },
        { label: 'Reported missed doses', value: tbData.filter((d) => d.adherence === 'missed_doses').length },
        {
          label: 'Treatment outcomes recorded',
          value: tbData.filter((d) => d.outcome && d.outcome !== 'Still on treatment').length,
        },
      ],
    },
  ];
}

export function summaryToCsv(sections: ReportSection[], facility: { name: string; mflCode: string }, label: string) {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = [
    `Facility,${esc(facility.name)}`,
    `MFL code,${esc(facility.mflCode)}`,
    `Period,${esc(label)}`,
    `Generated,${today()}`,
    '',
    'Section,Indicator,Total,Female,Male',
  ];
  for (const s of sections) {
    for (const r of s.rows) {
      const m = r.detail?.match(/F (\d+) · M (\d+)/);
      lines.push([esc(s.title), esc(r.label), r.value, m?.[1] ?? '', m?.[2] ?? ''].join(','));
    }
  }
  return lines.join('\n');
}
