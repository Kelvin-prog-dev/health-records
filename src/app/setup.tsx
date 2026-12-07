import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { pinProblem, setupFacility } from '@/db/users';
import { useSession } from '@/session';
import { Button } from '@/ui/button';
import { FormSection, TextField } from '@/ui/fields';
import { Banner, Header, Page } from '@/ui/layout';
import { Text } from '@/ui/text';

export default function SetupScreen() {
  const db = useSQLiteContext();
  const { reload, login } = useSession();
  const [facilityName, setFacilityName] = useState('');
  const [mfl, setMfl] = useState('');
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);

  async function save() {
    const e: Record<string, string | null> = {
      facilityName: facilityName.trim().length < 3 ? 'Enter the dispensary name.' : null,
      mfl: /^\d{5,6}$/.test(mfl.trim()) ? null : 'The MFL code is 5 or 6 digits, e.g. 10345.',
      name: name.trim().length < 3 ? 'Enter your full name.' : null,
      pin: pinProblem(pin),
      pin2: pin2 !== pin ? 'The two PINs do not match.' : null,
    };
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    setSaving(true);
    try {
      const userId = await setupFacility(db, { facilityName, mflCode: mfl, adminName: name, pin });
      await reload();
      await login(userId, pin);
    } catch (err) {
      Alert.alert('Setup was not saved', `${err instanceof Error ? err.message : String(err)}

Nothing was lost. Try again, and if it keeps happening, restart the app.`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <Header subtitle="First-time setup" title="Set up this phone" />
      <Page footer={<Button label="Save and start" icon="check" onPress={save} loading={saving} />}>
        <Text tone="muted">
          Records are kept on this phone and work without internet. They are shared with other phones at
          the same dispensary whenever there is a connection.
        </Text>

        <FormSection title="Dispensary">
          <TextField
            label="Dispensary name"
            placeholder="e.g. Kianyaga Dispensary"
            value={facilityName}
            onChangeText={setFacilityName}
            error={errors.facilityName}
            autoCapitalize="words"
          />
          <TextField
            label="MFL code"
            hint="Kenya Master Facility List code. Phones with the same code share records."
            keyboardType="number-pad"
            maxLength={6}
            value={mfl}
            onChangeText={setMfl}
            error={errors.mfl}
          />
        </FormSection>

        <FormSection title="Your account">
          <Text tone="muted">You will be the facility in-charge. You can add other staff later.</Text>
          <TextField
            label="Full name"
            placeholder="e.g. Grace Wanjiku"
            value={name}
            onChangeText={setName}
            error={errors.name}
            autoCapitalize="words"
          />
          <TextField
            label="Choose a PIN"
            hint="4 to 6 digits. You will use it to open the app."
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            value={pin}
            onChangeText={setPin}
            error={errors.pin}
          />
          <TextField
            label="Enter the PIN again"
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            value={pin2}
            onChangeText={setPin2}
            error={errors.pin2}
          />
        </FormSection>

        <Banner icon="information-outline">
          <Text variant="caption">
            Adding a second phone at the same dispensary? Enter the same MFL code. Existing records download
            the first time the phone is online.
          </Text>
        </Banner>
      </Page>
    </View>
  );
}
