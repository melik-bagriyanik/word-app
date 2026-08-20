import { Platform, type ViewStyle } from 'react-native';

/**
 * Exactly two shadows exist in this app: one for the front card of the deck,
 * one for the detail sheet. Everything else is separated by a hairline. Stacked
 * shadows are what make apps look cheap.
 *
 * Android reads only `elevation`; iOS reads the shadow* properties.
 */
function shadow(elevation: number, radius: number, opacity: number, y: number): ViewStyle {
  return Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#000',
      shadowOpacity: opacity,
      shadowRadius: radius,
      shadowOffset: { width: 0, height: y },
    },
    android: { elevation },
    default: {},
  });
}

export const shadows = {
  card: shadow(8, 24, 0.32, 10),
  sheet: shadow(16, 32, 0.4, -4),
} as const;
