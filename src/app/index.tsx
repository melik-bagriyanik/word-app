import { Redirect } from 'expo-router';

/**
 * Entry decision: onboarded users go to the deck, everyone else to onboarding.
 *
 * The flag is hardcoded until the onboarding store lands (step 9 wires the
 * persisted profile). Flip it to false to walk the onboarding routes.
 */
const HAS_ONBOARDED = true;

export default function Index() {
  return <Redirect href={HAS_ONBOARDED ? '/(tabs)' : '/(onboarding)/welcome'} />;
}
