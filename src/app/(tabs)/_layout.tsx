import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IconName } from '@/ui/button';
import { color, font } from '@/ui/tokens';

function TabIcon({ name, active, focused, tint }: { name: IconName; active: IconName; focused: boolean; tint: ColorValue }) {
  return <MaterialCommunityIcons name={focused ? active : name} size={26} color={tint as string} />;
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color.maroon,
        tabBarInactiveTintColor: color.inkMuted,
        tabBarLabelStyle: { fontFamily: font.bold, fontSize: 12 },
        tabBarStyle: {
          backgroundColor: color.page,
          borderTopColor: color.rule,
          height: 64 + insets.bottom,
          paddingTop: 6,
          paddingBottom: insets.bottom + 6,
        },
        sceneStyle: { backgroundColor: color.page },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: ({ color: c, focused }) => <TabIcon name="calendar-check-outline" active="calendar-check" focused={focused} tint={c} /> }} />
      <Tabs.Screen name="patients" options={{ title: 'Patients', tabBarIcon: ({ color: c, focused }) => <TabIcon name="account-multiple-outline" active="account-multiple" focused={focused} tint={c} /> }} />
      <Tabs.Screen name="reports" options={{ title: 'Reports', tabBarIcon: ({ color: c, focused }) => <TabIcon name="file-chart-outline" active="file-chart" focused={focused} tint={c} /> }} />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: ({ color: c, focused }) => <TabIcon name="dots-horizontal-circle-outline" active="dots-horizontal-circle" focused={focused} tint={c} /> }} />
    </Tabs>
  );
}
