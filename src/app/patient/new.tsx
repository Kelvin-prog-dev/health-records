import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Alert, View } from 'react-native';

import { PatientForm } from '@/components/patient-form';
import { createPatient, findDuplicates, fullName, type PatientInput } from '@/db/patients';
import { formatAge } from '@/domain/dates';
import { useSession } from '@/session';
import { Header } from '@/ui/layout';
import { useToast } from '@/ui/toast';
import { patientHref } from '@/routes';

export default function NewPatientScreen() {
  const db = useSQLiteContext();
  const { user } = useSession();
  const toast = useToast();

  async function save(input: PatientInput) {
    const dupes = await findDuplicates(db, input);
    if (dupes.length > 0) {
      const d = dupes[0];
      const proceed = await new Promise<boolean>((resolve) =>
        Alert.alert(
          'This patient may already be registered',
          `${fullName(d)}, ${d.sex === 'F' ? 'female' : 'male'}, ${formatAge(d.birth_date)}${d.village ? `, ${d.village}` : ''}.`,
          [
            { text: 'Open existing record', onPress: () => resolve(false) },
            { text: 'Register as new', style: 'destructive', onPress: () => resolve(true) },
          ],
          { cancelable: false },
        ),
      );
      if (!proceed) {
        router.replace(patientHref(d.id));
        return;
      }
    }
    const id = await createPatient(db, input, user?.id ?? null);
    toast(`${input.first_name.trim()} registered`);
    router.replace(patientHref(id));
  }

  return (
    <View style={{ flex: 1 }}>
      <Header back title="Register patient" />
      <PatientForm submitLabel="Register patient" onSubmit={save} />
    </View>
  );
}
