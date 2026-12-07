import type { AncData, Encounter, ImmunizationData, OpdData, TbData } from '@/db/encounters';
import { formatDate as formatDateSafe } from '@/domain/dates';
import { eddFromLmp, VACCINES } from '@/domain/schedules';

/** Plain-language lines describing a visit, for the patient history. */
export function encounterLines(e: Encounter, showClinical: boolean): string[] {
  const d = JSON.parse(e.data);
  const lines: string[] = [];
  switch (e.type) {
    case 'opd': {
      const o = d as OpdData;
      if (o.complaint) lines.push(o.complaint);
      const vitals = [o.temperature ? `Temp ${o.temperature}°C` : null, o.weight ? `Weight ${o.weight} kg` : null].filter(Boolean);
      if (vitals.length) lines.push(vitals.join(', '));
      if (showClinical && o.diagnosis) lines.push(`Diagnosis: ${o.diagnosis}`);
      if (showClinical && o.treatment) lines.push(`Treatment: ${o.treatment}`);
      break;
    }
    case 'immunization': {
      const i = d as ImmunizationData;
      const names = i.vaccines.map((c) => VACCINES.find((v) => v.code === c)?.name ?? c);
      lines.push(names.length ? names.join(', ') : 'No vaccines given');
      if (i.weight) lines.push(`Weight ${i.weight} kg`);
      if (i.notes) lines.push(i.notes);
      break;
    }
    case 'anc': {
      const a = d as AncData;
      lines.push(a.delivered ? 'Delivery recorded' : `ANC contact ${a.contact}`);
      if (a.lmp) lines.push(`LMP ${formatDateSafe(a.lmp)}, due ${formatDateSafe(eddFromLmp(a.lmp))}`);
      const vitals = [a.bp ? `BP ${a.bp}` : null, a.weight ? `Weight ${a.weight} kg` : null, a.hb ? `Hb ${a.hb} g/dL` : null].filter(Boolean);
      if (vitals.length) lines.push(vitals.join(', '));
      if (showClinical && a.notes) lines.push(a.notes);
      break;
    }
    case 'tb': {
      const t = d as TbData;
      lines.push(`${t.phase === 'intensive' ? 'Intensive' : 'Continuation'} phase, month ${t.month}`);
      lines.push(t.adherence === 'good' ? 'No missed doses' : 'Missed doses reported');
      if (t.sputum) lines.push(`Sputum: ${t.sputum}`);
      if (t.weight) lines.push(`Weight ${t.weight} kg`);
      if (t.outcome && t.outcome !== 'Still on treatment') lines.push(`Outcome: ${t.outcome}`);
      if (showClinical && t.notes) lines.push(t.notes);
      break;
    }
  }
  return lines;
}
