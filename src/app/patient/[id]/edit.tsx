import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { PatientForm } from '@/components/patient-form';
import { fullName, getPatient, updatePatient, type Patient, type PatientInput } from '@/db/patients';
import { useSession } from '@/session';
import { Header } from '@/ui/layout';
import { useToast } from '@/ui/toast';

export default function EditPatientScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { user } = useSession();
  const toast = useToast();
  const [patient, setPatient] = useState<Patient | null | undefined>(undefined);

  useEffect(() => {
    getPatient(db, id).then(setPatient);
  }, [db, id]);

  async function save(input: PatientInput) {
    await updatePatient(db, id, input, user?.id ?? null);
    toast('Details saved');
    router.back();
  }

  return (
    <View style={{ flex: 1 }}>
      <Header back subtitle={patient ? fullName(patient) : undefined} title="Edit details" />
      {patient && <PatientForm initial={patient} submitLabel="Save details" onSubmit={save} />}
    </View>
  );
}
