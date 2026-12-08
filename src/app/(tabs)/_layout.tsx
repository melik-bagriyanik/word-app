import { Tabs } from 'expo-router';
import { StyleSheet } from 'react-native';

import { BookOpen, Layers, User } from '@/components/ui/Icon';
import { useWordStore } from '@/store';
import { family } from '@/theme/fonts';
import { useTheme } from '@/theme/useTheme';

/**
 * Three tabs, Turkish labels — the audience is Turkish speakers learning
 * English, so the chrome is Turkish and only the vocabulary is English.
 *
 *   index    — the word deck, the app's home
 *   stories  — the "Öğreneceğim" pool and the story generator
 *   profile
 *
 * Using the JS `Tabs` rather than SDK 57's `NativeTabs`: the design calls for a
 * custom-styled bar (our own palette, our own icon set, hairline separator),
 * and NativeTabs deliberately defers appearance to the platform. Revisit if we
 * ever want the native look.
 */
export default function TabsLayout() {
  const { c } = useTheme();
  const poolSize = useWordStore((s) => s.unknownWords.length);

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
          title: 'Kelimeler',
          tabBarIcon: ({ color, size }) => <Layers color={color} size={size} strokeWidth={1.75} />,
        }}
      />
      <Tabs.Screen
        name="stories"
        options={{
          title: 'Hikâyeler',
          tabBarIcon: ({ color, size }) => <BookOpen color={color} size={size} strokeWidth={1.75} />,
          // The pool size: the number that unlocks a story at five.
          tabBarBadge: poolSize > 0 ? poolSize : undefined,
          tabBarBadgeStyle: {
            backgroundColor: c.learn,
            color: c.accentInk,
            fontFamily: family.semibold,
            fontSize: 11,
          },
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
