import { Tabs } from 'expo-router';
import { StyleSheet } from 'react-native';

import { BookOpen, House, Layers, User } from '@/components/ui/Icon';
import { useTheme } from '@/theme/useTheme';

/**
 * Four tabs, Turkish labels — the audience is Turkish speakers learning
 * English, so the chrome is Turkish and only the vocabulary is English.
 *
 * Using the JS `Tabs` rather than SDK 57's `NativeTabs`: the design calls for a
 * custom-styled bar (our own palette, our own icon set, hairline separator),
 * and NativeTabs deliberately defers appearance to the platform. Revisit if we
 * ever want the native look.
 */
export default function TabsLayout() {
  const { c } = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.text3,
        tabBarStyle: {
          backgroundColor: c.surface,
          borderTopColor: c.line,
          borderTopWidth: StyleSheet.hairlineWidth,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '500', letterSpacing: 0.2 },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Ana Sayfa',
          tabBarIcon: ({ color, size }) => <House color={color} size={size} strokeWidth={1.75} />,
        }}
      />
      <Tabs.Screen
        name="learn"
        options={{
          title: 'Öğren',
          tabBarIcon: ({ color, size }) => <Layers color={color} size={size} strokeWidth={1.75} />,
        }}
      />
      <Tabs.Screen
        name="stories"
        options={{
          title: 'Hikâyeler',
          tabBarIcon: ({ color, size }) => <BookOpen color={color} size={size} strokeWidth={1.75} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profil',
          tabBarIcon: ({ color, size }) => <User color={color} size={size} strokeWidth={1.75} />,
        }}
      />
    </Tabs>
  );
}
