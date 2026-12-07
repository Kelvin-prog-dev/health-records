import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { DueRow } from '@/components/due-row';
import { encounterLines } from '@/components/encounter-summary';
import { audit } from '@/db/audit';
import { getPatientDue, type DueItem } from '@/db/due';
import { listEncounters, vaccinesGiven, type Encounter } from '@/db/encounters';
import { cardNumber, displayPhone, fullName, getPatient, type Patient } from '@/db/patients';
import { can } from '@/db/users';
import { ageInYears, formatAge, formatDate, today } from '@/domain/dates';
import { ENCOUNTER_LABELS, VACCINES, vaccinesDueByAge, type EncounterType } from '@/domain/schedules';
import { useSession } from '@/session';
import type { IconName } from '@/ui/button';
import { Badge, DateBlock, Empty, Fact, Header, ListHeading, Row } from '@/ui/layout';
import { Text } from '@/ui/text';
import { color, radius, space } from '@/ui/tokens';
import { editPatientHref } from '@/routes';

const VISIT_ACTIONS: { type: EncounterType; icon: IconName }[] = [
  { type: 'opd', icon: 'stethoscope' },
  { type: 'immunization', icon: 'needle' },
  { type: 'anc', icon: 'human-pregnant' },
  { type: 'tb', icon: 'pill' },
];

export default function PatientScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { user } = useSession();
  const [patient, setPatient] = useState<Patient | null | undefined>(undefined);
  const [encounters, setEncounters] = useState<Encounter[]>([]);
  const [due, setDue] = useState<DueItem[]>([]);
  const [given, setGiven] = useState<Map<string, string>>(new Map());

  const load = useCallback(async () => {
    const [p, e, d, g] = await Promise.all([getPatient(db, id), listEncounters(db, id), getPatientDue(db, id), vaccinesGiven(db, id)]);
    setPatient(p);
    setEncounters(e);
    setDue(d);
    setGiven(g);
  }, [db, id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    audit(db, user?.id ?? null, 'view_patient', id);
  }, [db, id, user?.id]);

  if (patient === undefined) return <View style={{ flex: 1, backgroundColor: color.page }} />;
  if (!patient) {
    return (
      <View style={{ flex: 1, backgroundColor: color.page }}>
        <Header back title="Patient not found" />
        <Empty icon="account-question-outline" title="This record is not on this phone" body="It may not have synced yet. Pull down on the Today screen to sync, then try again." />
      </View>
    );
  }

  const isChild = (ageInYears(patient.birth_date) ?? 99) < 5;
  const canRecord = can.recordVisits(user);
  const showClinical = can.viewClinicalNotes(user);
  const visitTypes = VISIT_ACTIONS.filter(
    (a) => !(a.type === 'anc' && (patient.sex === 'M' || isChild)) && !(a.type === 'immunization' && !isChild && given.size === 0),
  );
  const missed = isChild ? vaccinesDueByAge(patient.birth_date, today()).filter((v) => v.code !== 'YF' && !given.has(v.code)) : [];

  return (
    <View style={{ flex: 1, backgroundColor: color.page }}>
      <Header
        back
        subtitle={`Card ${cardNumber(patient.id)}`}
        title={fullName(patient)}
        action={{ icon: 'pencil-outline', label: 'Edit details', onPress: () => router.push(editPatientHref(patient.id)) }}>
        <View style={styles.facts}>
          <Text tone="onMaroon">
            {patient.sex === 'F' ? 'Female' : 'Male'}, {formatAge(patient.birth_date)}
            {patient.birth_date && (patient.dob_estimated ? ' (estimated)' : `, born ${formatDate(patient.birth_date)}`)}
          </Text>
        </View>
      </Header>

      <ScrollView contentContainerStyle={{ paddingBottom: space.xxl * 2 }}>
        <View style={styles.factGrid}>
          <Fact label="Phone" value={displayPhone(patient.phone) ?? 'Not recorded'} />
          <Fact
            label="SMS reminders"
            value={
              <View style={{ marginTop: 2 }}>
                {patient.sms_consent ? <Badge label="Agreed" tone="done" icon="check" /> : <Badge label="Not agreed" tone="neutral" />}
              </View>
            }
          />
          <Fact label="Village" value={patient.village ?? 'Not recorded'} />
          {(patient.caregiver_name || isChild) && <Fact label="Caregiver" value={patient.caregiver_name ?? 'Not recorded'} />}
        </View>

        {canRecord && (
          <View style={styles.section}>
            <Text variant="heading" accessibilityRole="header">
              Record a visit
            </Text>
            <View style={styles.actions}>
              {visitTypes.map((a) => (
                <Pressable
                  key={a.type}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/visit/new', params: { patientId: patient.id, type: a.type } })}
                  style={({ pressed }) => [styles.action, pressed && { backgroundColor: color.maroonTint }]}>
                  <MaterialCommunityIcons name={a.icon} size={24} color={color.maroon} />
                  <Text variant="bodyBold" style={{ flexShrink: 1 }}>
                    {ENCOUNTER_LABELS[a.type]}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {due.length > 0 && (
          <>
            <ListHeading title="Next visits" count={due.length} />
            {due.map((d) => (
              <DueRow key={d.type} item={d} onChanged={load} showName={false} />
            ))}
          </>
        )}

        {isChild && (
          <>
            <ListHeading title="Vaccines" count={given.size} />
            {missed.length > 0 && (
              <View style={styles.missed}>
                <MaterialCommunityIcons name="alert-circle-outline" size={20} color={color.maroon} />
                <Text variant="body" style={{ flex: 1 }}>
                  Missed for age: {missed.map((v) => v.name).join(', ')}
                </Text>
              </View>
            )}
            <View style={styles.vaccines}>
              {VACCINES.filter((v) => v.code !== 'YF' || given.has('YF')).map((v) => {
                const date = given.get(v.code);
                return (
                  <View key={v.code} style={styles.vaccine} accessibilityLabel={`${v.name}: ${date ? `given ${formatDate(date)}` : 'not given'}`}>
                    <MaterialCommunityIcons
                      name={date ? 'check-circle' : 'circle-outline'}
                      size={18}
                      color={date ? color.green : color.rule}
                    />
                    <Text variant="caption" tone={date ? 'ink' : 'muted'} style={{ flex: 1 }} numberOfLines={1}>
                      {v.name}
                    </Text>
                  </View>
                );
              })}
            </View>
          </>
        )}

        <ListHeading title="History" count={encounters.length} />
        {encounters.length === 0 ? (
          <Text tone="muted" style={{ padding: space.lg }}>
            No visits recorded yet.{canRecord ? ' Choose a visit type above to record the first one.' : ''}
          </Text>
        ) : (
          encounters.map((e) => (
            <Row key={e.id} style={{ alignItems: 'flex-start' }}>
              <DateBlock date={e.date} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyBold">{ENCOUNTER_LABELS[e.type]}</Text>
                {encounterLines(e, showClinical).map((l, i) => (
                  <Text key={i} variant="body">
                    {l}
                  </Text>
                ))}
                <Text variant="caption" tone="muted">
                  {e.next_due ? `Next visit ${formatDate(e.next_due)}` : 'No next visit set'}
                  {e.created_by ? `. Recorded by ${e.created_by}` : ''}
                </Text>
              </View>
            </Row>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  facts: { paddingHorizontal: space.sm },
  factGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: space.lg,
    columnGap: space.lg,
    padding: space.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  section: { padding: space.lg, gap: space.md },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  action: {
    flexBasis: '48%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 56,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: color.rule,
  },
  missed: { flexDirection: 'row', gap: space.sm, padding: space.lg, paddingBottom: 0, alignItems: 'flex-start' },
  vaccines: { flexDirection: 'row', flexWrap: 'wrap', padding: space.lg, rowGap: space.sm },
  vaccine: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: space.sm },
});
