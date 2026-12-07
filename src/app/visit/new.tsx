import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { Alert, View } from 'react-native';

import {
  createEncounter,
  latestEncounter,
  parseData,
  vaccinesGiven,
  type AncData,
  type EncounterData,
  type ImmunizationData,
  type OpdData,
  type TbData,
} from '@/db/encounters';
import { fullName, getPatient, type Patient } from '@/db/patients';
import { can } from '@/db/users';
import { addDays, formatAge, formatDate, today } from '@/domain/dates';
import {
  eddFromLmp,
  ENCOUNTER_LABELS,
  gestationWeeks,
  nextAncDue,
  nextImmunizationDue,
  nextTbDue,
  TB_OUTCOMES,
  VACCINES,
  vaccinesDueByAge,
  type EncounterType,
  type TbPhase,
} from '@/domain/schedules';
import { useSession } from '@/session';
import { Button } from '@/ui/button';
import { CheckRow, Choice, DateField, FormSection, TextField } from '@/ui/fields';
import { Banner, Empty, Header, Page } from '@/ui/layout';
import { Text } from '@/ui/text';
import { useToast } from '@/ui/toast';

/** Parses an optional number field. Returns undefined for empty, NaN for invalid. */
function num(s: string): number | undefined {
  const t = s.trim().replace(',', '.');
  if (!t) return undefined;
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

function rangeError(value: number | undefined, min: number, max: number, what: string) {
  if (value === undefined) return null;
  if (Number.isNaN(value) || value < min || value > max) return `Enter ${what} between ${min} and ${max}.`;
  return null;
}

interface Prior {
  given: Map<string, string>;
  lastAnc: AncData | null;
  lastTb: TbData | null;
}

export default function NewVisitScreen() {
  const { patientId, type } = useLocalSearchParams<{ patientId: string; type: EncounterType }>();
  const db = useSQLiteContext();
  const { user } = useSession();
  const toast = useToast();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [prior, setPrior] = useState<Prior | null>(null);

  useEffect(() => {
    (async () => {
      const [p, given, anc, tb] = await Promise.all([
        getPatient(db, patientId),
        vaccinesGiven(db, patientId),
        latestEncounter(db, patientId, 'anc'),
        latestEncounter(db, patientId, 'tb'),
      ]);
      setPatient(p);
      setPrior({
        given,
        lastAnc: anc ? parseData<AncData>(anc) : null,
        lastTb: tb ? parseData<TbData>(tb) : null,
      });
    })();
  }, [db, patientId]);

  if (!can.recordVisits(user)) {
    return (
      <View style={{ flex: 1 }}>
        <Header back title={ENCOUNTER_LABELS[type]} />
        <Empty icon="lock-outline" title="Only nurses and clinical officers can record visits" body="Ask the facility in-charge if your role should change." />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Header back subtitle={patient ? `${fullName(patient)}, ${formatAge(patient.birth_date)}` : undefined} title={ENCOUNTER_LABELS[type]} />
      {patient && prior && (
        <VisitForm
          patient={patient}
          type={type}
          prior={prior}
          onSave={async (date, data, nextDue) => {
            await createEncounter(db, { patientId, type, date, data, nextDue }, user);
            toast(nextDue ? `Visit saved. Next visit ${formatDate(nextDue)}` : 'Visit saved');
            router.back();
          }}
        />
      )}
    </View>
  );
}

function VisitForm({
  patient,
  type,
  prior,
  onSave,
}: {
  patient: Patient;
  type: EncounterType;
  prior: Prior;
  onSave: (date: string, data: EncounterData, nextDue: string | null) => Promise<void>;
}) {
  const [date, setDate] = useState<string | null>(today());
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [weight, setWeight] = useState('');
  const [notes, setNotes] = useState('');

  // OPD
  const [complaint, setComplaint] = useState('');
  const [temp, setTemp] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [treatment, setTreatment] = useState('');

  // Immunization: pre-tick what the child is due for by age and has not had.
  const [vaccines, setVaccines] = useState<Set<string>>(
    () => new Set(vaccinesDueByAge(patient.birth_date, today()).filter((v) => v.code !== 'YF' && !prior.given.has(v.code)).map((v) => v.code)),
  );

  // ANC
  const [lmp, setLmp] = useState<string | null>(prior.lastAnc?.lmp ?? null);
  const [contact, setContact] = useState(String((prior.lastAnc && !prior.lastAnc.delivered ? prior.lastAnc.contact : 0) + 1));
  const [bp, setBp] = useState('');
  const [hb, setHb] = useState('');
  const [delivered, setDelivered] = useState(false);

  // TB
  const [phase, setPhase] = useState<TbPhase>(prior.lastTb?.phase ?? 'intensive');
  const [month, setMonth] = useState(String(prior.lastTb ? prior.lastTb.month + (prior.lastTb.phase === 'intensive' ? 0 : 1) : 1));
  const [sputum, setSputum] = useState<'not_done' | 'negative' | 'positive'>('not_done');
  const [adherence, setAdherence] = useState<'good' | 'missed_doses'>('good');
  const [outcome, setOutcome] = useState<string>('Still on treatment');

  // Next visit: suggested from the schedule until the nurse changes it.
  const suggested = useMemo(() => {
    const d = date ?? today();
    switch (type) {
      case 'immunization':
        return nextImmunizationDue(patient.birth_date, new Set([...prior.given.keys(), ...vaccines]), d)?.due ?? null;
      case 'anc':
        return delivered ? null : nextAncDue(lmp, d);
      case 'tb':
        return outcome === 'Still on treatment' ? nextTbDue(phase, d) : null;
      default:
        return null;
    }
  }, [type, date, patient.birth_date, prior.given, vaccines, delivered, lmp, outcome, phase]);
  const [nextDue, setNextDue] = useState<string | null>(null);
  const [nextTouched, setNextTouched] = useState(false);
  const next = nextTouched ? nextDue : suggested;

  const nextHint = (() => {
    if (nextTouched) return 'Set by you.';
    if (type === 'immunization') {
      const n = nextImmunizationDue(patient.birth_date, new Set([...prior.given.keys(), ...vaccines]), date ?? today());
      return n ? `Suggested from the KEPI schedule: ${n.vaccines.map((v) => v.name).join(', ')}.` : 'Routine schedule complete.';
    }
    if (type === 'anc') return delivered ? 'ANC follow-up ends after delivery.' : 'Suggested from the 8-contact ANC schedule.';
    if (type === 'tb')
      return outcome !== 'Still on treatment'
        ? 'Treatment has ended, so no next visit.'
        : phase === 'intensive'
          ? 'Intensive phase: drug collection every 2 weeks.'
          : 'Continuation phase: drug collection every 4 weeks.';
    return 'Only if the patient should come back for review.';
  })();

  async function submit() {
    const e: Record<string, string | null> = {
      date: date ? null : 'Choose the visit date.',
      weight: rangeError(num(weight), 0.5, 250, 'weight in kg'),
      next: next && date && next <= date ? 'The next visit must be after this visit.' : null,
    };
    let data: EncounterData;
    switch (type) {
      case 'opd':
        e.complaint = complaint.trim() ? null : 'Enter the main complaint.';
        e.temp = rangeError(num(temp), 30, 45, 'temperature in °C');
        data = {
          complaint: complaint.trim(),
          temperature: num(temp) ?? null,
          weight: num(weight) ?? null,
          diagnosis: diagnosis.trim(),
          treatment: treatment.trim(),
        } satisfies OpdData;
        break;
      case 'immunization':
        e.vaccines = vaccines.size ? null : 'Tick at least one vaccine given today.';
        data = { vaccines: [...vaccines], weight: num(weight) ?? null, notes: notes.trim() } satisfies ImmunizationData;
        break;
      case 'anc':
        e.contact = /^[1-9]\d?$/.test(contact.trim()) ? null : 'Enter the contact number, e.g. 2.';
        e.bp = bp.trim() && !/^\d{2,3}\/\d{2,3}$/.test(bp.trim()) ? 'Write BP like 120/80.' : null;
        e.hb = rangeError(num(hb), 2, 25, 'Hb in g/dL');
        e.lmp = lmp && date && lmp > date ? 'LMP must be before the visit date.' : null;
        data = {
          lmp,
          contact: Number(contact),
          weight: num(weight) ?? null,
          bp: bp.trim(),
          hb: num(hb) ?? null,
          notes: notes.trim(),
          delivered,
        } satisfies AncData;
        break;
      case 'tb':
        e.month = /^([1-9]|1\d|2[0-4])$/.test(month.trim()) ? null : 'Enter the treatment month, 1 to 24.';
        data = {
          phase,
          month: Number(month),
          weight: num(weight) ?? null,
          sputum: sputum === 'not_done' ? '' : sputum === 'negative' ? 'Negative' : 'Positive',
          adherence,
          outcome,
          notes: notes.trim(),
        } satisfies TbData;
        break;
    }
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    setSaving(true);
    try {
      await onSave(date!, data, next);
    } catch (err) {
      Alert.alert('Visit not saved', `${err instanceof Error ? err.message : String(err)}

Nothing was lost. Try again, and if it keeps happening, restart the app.`);
    } finally {
      setSaving(false);
    }
  }

  const ga = type === 'anc' && lmp && date ? gestationWeeks(lmp, date) : null;

  return (
    <Page footer={<Button label="Save visit" icon="check" onPress={submit} loading={saving} />}>
      <DateField label="Visit date" value={date} onChange={setDate} maximumDate={today()} minimumDate={patient.birth_date ?? undefined} error={errors.date} />

      {type === 'opd' && (
        <FormSection title="Visit">
          <TextField label="Main complaint" placeholder="e.g. Fever and cough for 3 days" value={complaint} onChangeText={setComplaint} error={errors.complaint} multiline />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <TextField label="Temperature" optional keyboardType="decimal-pad" suffix="°C" value={temp} onChangeText={setTemp} error={errors.temp} />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label="Weight" optional keyboardType="decimal-pad" suffix="kg" value={weight} onChangeText={setWeight} error={errors.weight} />
            </View>
          </View>
          <TextField label="Diagnosis" optional value={diagnosis} onChangeText={setDiagnosis} />
          <TextField label="Treatment given" optional value={treatment} onChangeText={setTreatment} multiline />
        </FormSection>
      )}

      {type === 'immunization' && (
        <FormSection title="Vaccines given today">
          {errors.vaccines && (
            <Text variant="caption" tone="maroon">
              {errors.vaccines}
            </Text>
          )}
          {!patient.birth_date && (
            <Banner icon="information-outline">
              <Text variant="caption">Add the date of birth to get schedule suggestions.</Text>
            </Banner>
          )}
          {[...new Set(VACCINES.map((v) => v.group))].map((group) => (
            <View key={group} style={{ gap: 2 }}>
              <Text variant="label" tone="muted">
                {group}
              </Text>
              {VACCINES.filter((v) => v.group === group).map((v) => {
                const givenOn = prior.given.get(v.code);
                return (
                  <CheckRow
                    key={v.code}
                    label={v.name}
                    hint={givenOn ? `Already given ${formatDate(givenOn)}` : undefined}
                    checked={!!givenOn || vaccines.has(v.code)}
                    disabled={!!givenOn}
                    onChange={(c) =>
                      setVaccines((s) => {
                        const n = new Set(s);
                        if (c) n.add(v.code);
                        else n.delete(v.code);
                        return n;
                      })
                    }
                  />
                );
              })}
            </View>
          ))}
          <TextField label="Weight" optional keyboardType="decimal-pad" suffix="kg" value={weight} onChangeText={setWeight} error={errors.weight} />
          <TextField label="Notes" optional value={notes} onChangeText={setNotes} placeholder="e.g. batch number, reaction" />
        </FormSection>
      )}

      {type === 'anc' && (
        <FormSection title="Antenatal visit">
          <DateField
            label="Last menstrual period (LMP)"
            optional
            value={lmp}
            onChange={setLmp}
            maximumDate={date ?? today()}
            minimumDate={addDays(date ?? today(), -300)}
            error={errors.lmp}
            hint={lmp ? `${ga} weeks pregnant. Expected delivery ${formatDate(eddFromLmp(lmp))}.` : 'Used to work out gestation and the next contact.'}
          />
          <TextField label="ANC contact number" keyboardType="number-pad" maxLength={2} value={contact} onChangeText={setContact} error={errors.contact} hint="1 for the first visit in this pregnancy." />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <TextField label="Blood pressure" optional placeholder="120/80" keyboardType="numbers-and-punctuation" value={bp} onChangeText={setBp} error={errors.bp} />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label="Weight" optional keyboardType="decimal-pad" suffix="kg" value={weight} onChangeText={setWeight} error={errors.weight} />
            </View>
          </View>
          <TextField label="Haemoglobin" optional keyboardType="decimal-pad" suffix="g/dL" value={hb} onChangeText={setHb} error={errors.hb} />
          <TextField label="Notes" optional value={notes} onChangeText={setNotes} multiline />
          <CheckRow label="Baby has been delivered" hint="Ends antenatal follow-up for this pregnancy." checked={delivered} onChange={setDelivered} />
        </FormSection>
      )}

      {type === 'tb' && (
        <FormSection title="TB follow-up">
          <Choice
            label="Treatment phase"
            value={phase}
            onChange={setPhase}
            options={[
              { value: 'intensive', label: 'Intensive' },
              { value: 'continuation', label: 'Continuation' },
            ]}
          />
          <TextField label="Month of treatment" keyboardType="number-pad" maxLength={2} value={month} onChangeText={setMonth} error={errors.month} />
          <Choice
            label="Doses since last visit"
            value={adherence}
            onChange={setAdherence}
            options={[
              { value: 'good', label: 'None missed' },
              { value: 'missed_doses', label: 'Some missed' },
            ]}
          />
          <Choice
            label="Sputum result"
            value={sputum}
            onChange={setSputum}
            options={[
              { value: 'not_done', label: 'Not done' },
              { value: 'negative', label: 'Negative' },
              { value: 'positive', label: 'Positive' },
            ]}
          />
          <TextField label="Weight" optional keyboardType="decimal-pad" suffix="kg" value={weight} onChangeText={setWeight} error={errors.weight} />
          <Choice label="Treatment status" value={outcome} onChange={setOutcome} options={TB_OUTCOMES.map((o) => ({ value: o, label: o }))} />
          <TextField label="Notes" optional value={notes} onChangeText={setNotes} multiline />
        </FormSection>
      )}

      <FormSection title="Next visit">
        <DateField
          label="Next visit date"
          optional={type === 'opd'}
          clearable
          value={next}
          onChange={(v) => {
            setNextTouched(true);
            setNextDue(v);
          }}
          minimumDate={addDays(date ?? today(), 1)}
          error={errors.next}
          hint={next ? nextHint : type === 'opd' ? 'Only if the patient should come back for review.' : 'No next visit. The patient will not appear on the Today list.'}
        />
        {nextTouched && suggested !== nextDue && (
          <Button
            kind="quiet"
            icon="restore"
            label={suggested ? `Use suggested date, ${formatDate(suggested)}` : 'Use suggestion (no next visit)'}
            onPress={() => setNextTouched(false)}
          />
        )}
      </FormSection>
    </Page>
  );
}
