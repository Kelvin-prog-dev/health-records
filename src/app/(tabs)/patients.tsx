import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, TextInput, View } from 'react-native';

import { cardNumber, countPatients, fullName, listPatients, type Patient } from '@/db/patients';
import { formatAge } from '@/domain/dates';
import { useSession } from '@/session';
import { Button } from '@/ui/button';
import { Chevron, Empty, Header, Row } from '@/ui/layout';
import { Text } from '@/ui/text';
import { color, font, radius, space } from '@/ui/tokens';
import { patientHref } from '@/routes';

export default function PatientsScreen() {
  const db = useSQLiteContext();
  const { facility } = useSession();
  const [search, setSearch] = useState('');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [total, setTotal] = useState<number | null>(null);

  const load = useCallback(async () => {
    const [list, n] = await Promise.all([listPatients(db, search), countPatients(db)]);
    setPatients(list);
    setTotal(n);
  }, [db, search]);

  // Search as you type, with a short pause so slow phones keep up.
  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <View style={{ flex: 1, backgroundColor: color.page }}>
      <Header
        subtitle={facility?.name}
        title="Patients"
        action={{ icon: 'account-plus-outline', label: 'Register patient', onPress: () => router.push('/patient/new') }}>
        <View style={styles.search}>
          <MaterialCommunityIcons name="magnify" size={22} color={color.inkMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Name, phone, village or card number"
            placeholderTextColor={color.inkMuted}
            accessibilityLabel="Search patients"
            style={styles.searchInput}
            cursorColor={color.maroon}
            returnKeyType="search"
            maxFontSizeMultiplier={1.4}
          />
          {search.length > 0 && (
            <MaterialCommunityIcons
              name="close-circle"
              size={20}
              color={color.inkMuted}
              accessibilityLabel="Clear search"
              onPress={() => setSearch('')}
            />
          )}
        </View>
      </Header>

      <FlatList
        data={patients}
        keyExtractor={(p) => p.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          total ? (
            <Text variant="caption" tone="muted" style={styles.count}>
              {search ? `${patients.length} found` : `${total} registered. Newest first.`}
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <Row
            onPress={() => router.push(patientHref(item.id))}
            accessibilityLabel={`${fullName(item)}, ${item.sex === 'F' ? 'female' : 'male'}, ${formatAge(item.birth_date)}`}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyBold" numberOfLines={1}>
                {fullName(item)}
              </Text>
              <Text variant="caption" tone="muted" numberOfLines={1}>
                {item.sex === 'F' ? 'Female' : 'Male'}, {formatAge(item.birth_date)}
                {item.village ? `, ${item.village}` : ''}
              </Text>
            </View>
            <Text variant="caption" tone="muted">
              {cardNumber(item.id)}
            </Text>
            <Chevron />
          </Row>
        )}
        ListEmptyComponent={
          total === null ? undefined : search ? (
            <Empty
              icon="account-search-outline"
              title={`No patient matches “${search}”`}
              body="Check the spelling, try the phone number, or register them as a new patient."
              action={<Button label="Register patient" icon="account-plus-outline" onPress={() => router.push('/patient/new')} />}
            />
          ) : (
            <Empty
              icon="account-multiple-plus-outline"
              title="No patients yet"
              body="Register the first patient. Their record stays on this phone and syncs when there is internet."
              action={<Button label="Register patient" icon="account-plus-outline" onPress={() => router.push('/patient/new')} />}
            />
          )
        }
        contentContainerStyle={{ paddingBottom: space.xxl }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: color.page,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    marginHorizontal: space.sm,
    minHeight: 50,
  },
  searchInput: { flex: 1, fontFamily: font.regular, fontSize: 17, color: color.ink, paddingVertical: space.sm },
  count: { paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.xs },
});
