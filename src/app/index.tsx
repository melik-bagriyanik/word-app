import { Redirect } from 'expo-router';

import { useSettingsStore } from '@/store';

/** Entry decision: onboarded learners go to today's screen, everyone else to onboarding. */
export default function Index() {
  const onboarded = useSettingsStore((s) => s.onboarded);
  return <Redirect href={onboarded ? '/(tabs)' : '/(onboarding)/welcome'} />;
}
