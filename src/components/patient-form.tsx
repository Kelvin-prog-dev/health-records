import { useState } from 'react';
import { Alert, View } from 'react-native';

import { displayPhone, normalizePhone, type Patient, type PatientInput, type Sex } from '@/db/patients';
import { addMonths, ageInYears, formatAge, today } from '@/domain/dates';
import { Button } from '@/ui/button';
import { CheckRow, Choice, DateField, FormSection, TextField } from '@/ui/fields';
import { Page } from '@/ui/layout';
import { Text } from '@/ui/text';

type DobMode = 'exact' | 'age';

/** Shared by "Register patient" and "Edit details". */
export function PatientForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial?: Patient | null;
  submitLabel: string;
  onSubmit: (input: PatientInput) => Promise<void>;
}) {
  const [first, setFirst] = useState(initial?.first_name ?? '');
  const [last, setLast] = useState(initial?.last_name ?? '');
  const [sex, setSex] = useState<Sex | null>(initial?.sex ?? null);
  const [dobMode, setDobMode] = useState<DobMode>(initial?.dob_estimated ? 'age' : 'exact');
  const [dob, setDob] = useState<string | null>(initial?.birth_date ?? null);
  const [ageYears, setAgeYears] = useState(
    initial?.dob_estimated && initial.birth_date ? String(ageInYears(initial.birth_date) ?? '') : '',
  );
  const [phone, setPhone] = useState(displayPhone(initial?.phone ?? null) ?? '');
  const [village, setVillage] = useState(initial?.village ?? '');
  const [caregiver, setCaregiver] = useState(initial?.caregiver_name ?? '');
  const [consent, setConsent] = useState(Boolean(initial?.sms_consent));
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);

  const initialAge =
    initial?.dob_estimated && initial.birth_date ? String(ageInYears(initial.birth_date) ?? '') : null;
  const birthDate =
    dobMode === 'exact'
      ? dob
      : ageYears.trim() === initialAge
        ? initial!.birth_date // unchanged estimate: keep it, so editing other fields doesn't move it
        : /^\d{1,3}$/.test(ageYears.trim())
          ? addMonths(today(), -12 * Number(ageYears))
          : null;
  const isChild = birthDate != null && (ageInYears(birthDate) ?? 99) < 15;

  async function submit() {
    const phoneNorm = phone.trim() ? normalizePhone(phone) : null;
    const e: Record<string, string | null> = {
      first: first.trim() ? null : 'Enter the first name.',
      last: last.trim() ? null : 'Enter the last name.',
      sex: sex ? null : 'Choose female or male.',
      age:
        dobMode === 'age' && ageYears.trim() && !/^\d{1,3}$/.test(ageYears.trim())
          ? 'Enter age in whole years, e.g. 34.'
          : null,
      phone: phone.trim() && !phoneNorm ? 'Enter a Kenyan mobile number, e.g. 0712 345 678.' : null,
    };
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    setSaving(true);
    try {
      await onSubmit({
        first_name: first,
        last_name: last,
        sex: sex!,
        birth_date: birthDate,
        dob_estimated: dobMode === 'age',
        phone: phoneNorm,
        village,
        caregiver_name: caregiver,
        sms_consent: consent && !!phoneNorm,
      });
    } catch (err) {
      Alert.alert('Patient not saved', `${err instanceof Error ? err.message : String(err)}

Nothing was lost. Try again, and if it keeps happening, restart the app.`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Page footer={<Button label={submitLabel} icon="check" onPress={submit} loading={saving} />}>
      <FormSection title="Who">
        <TextField label="First name" value={first} onChangeText={setFirst} error={errors.first} autoCapitalize="words" />
        <TextField label="Last name" value={last} onChangeText={setLast} error={errors.last} autoCapitalize="words" />
        <Choice
          label="Sex"
          value={sex}
          onChange={setSex}
          error={errors.sex}
          options={[
            { value: 'F', label: 'Female' },
            { value: 'M', label: 'Male' },
          ]}
        />
      </FormSection>

      <FormSection title="Age">
        <Choice
          label="What do you know?"
          value={dobMode}
          onChange={setDobMode}
          options={[
            { value: 'exact', label: 'Date of birth' },
            { value: 'age', label: 'Age only' },
          ]}
        />
        {dobMode === 'exact' ? (
          <DateField
            label="Date of birth"
            value={dob}
            onChange={setDob}
            maximumDate={today()}
            hint={dob ? `Age ${formatAge(dob)}` : 'From the clinic card, birth notification or ID.'}
          />
        ) : (
          <TextField
            label="Age in years"
            keyboardType="number-pad"
            maxLength={3}
            value={ageYears}
            onChangeText={setAgeYears}
            error={errors.age}
            hint="Saved as an estimated date of birth."
            suffix="years"
          />
        )}
      </FormSection>

      <FormSection title="Contact">
        <TextField
          label="Phone"
          optional
          keyboardType="phone-pad"
          placeholder="0712 345 678"
          value={phone}
          onChangeText={setPhone}
          error={errors.phone}
          hint={isChild ? "Caregiver's phone, for reminders." : 'Used for visit reminders.'}
        />
        <CheckRow
          label="Agrees to SMS reminders"
          hint={
            phone.trim()
              ? 'Ask the patient first. Messages only give the date and the dispensary name.'
              : 'Add a phone number first.'
          }
          checked={consent && !!phone.trim()}
          onChange={setConsent}
          disabled={!phone.trim()}
        />
        <TextField label="Village" optional value={village} onChangeText={setVillage} autoCapitalize="words" />
        {(isChild || caregiver) && (
          <TextField
            label="Caregiver's name"
            optional
            value={caregiver}
            onChangeText={setCaregiver}
            autoCapitalize="words"
            hint="Mother, father or guardian who brings the child."
          />
        )}
      </FormSection>

      {!initial && (
        <View>
          <Text variant="caption" tone="muted">
            The record is saved on this phone straight away, even without internet.
          </Text>
        </View>
      )}
    </Page>
  );
}
