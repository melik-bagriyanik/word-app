import { Redirect, Tabs } from 'expo-router';
import { StyleSheet } from 'react-native';

import { BookOpen, House, Layers, User } from '@/components/ui/Icon';
import { useToday } from '@/hooks/useToday';
import { useSettingsStore } from '@/store/useSettingsStore';
import { family } from '@/theme/fonts';
import { useTheme } from '@/theme/useTheme';

/**
 * Four tabs (plan §5): Bugün · Öğren · Hikâyeler · Profil. Turkish labels —
 * the audience is Turkish speakers learning English, so the chrome is
 * Turkish and only the vocabulary is English.
 *
 * Using the JS `Tabs` rather than SDK 57's `NativeTabs`: the design calls for a
 * custom-styled bar (our own palette, our own icon set, hairline separator),
 * and NativeTabs deliberately defers appearance to the platform.
 *
 * The onboarding gate lives here rather than only in app/index.tsx, so a deep
 * link into a tab can't skip it.
 */
export default function TabsLayout() {
  const { c } = useTheme();
  const onboarded = useSettingsStore((s) => s.onboarded);
  const { due, struggling } = useToday();

  if (!onboarded) {
    return <Redirect href="/(onboarding)/welcome" />;
  }

  const badgeStyle = {
    color: c.accentInk,
    fontFamily: family.semibold,
    fontSize: 11,
  };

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
          title: 'Bugün',
          tabBarIcon: ({ color, size }) => <House color={color} size={size} strokeWidth={1.75} />,
          // Reviews waiting right now — the one number worth a badge. They start
          // from this tab's button; the deck only introduces new words.
          tabBarBadge: due > 0 ? due : undefined,
          tabBarBadgeStyle: { ...badgeStyle, backgroundColor: c.accent },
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
          // The pool unlocks a story at five; below that a badge would only nag.
          tabBarBadge: struggling >= 5 ? struggling : undefined,
          tabBarBadgeStyle: { ...badgeStyle, backgroundColor: c.learn },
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
