import { Stack } from 'expo-router';

import { useTheme } from '@/theme/useTheme';

export default function OnboardingLayout() {
  const { c } = useTheme();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: c.bg },
        // Onboarding reads as one forward motion, not a stack of pages.
        animation: 'slide_from_right',
      }}
    />
  );
}
