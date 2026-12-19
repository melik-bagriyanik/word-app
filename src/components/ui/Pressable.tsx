import * as Haptics from 'expo-haptics';
import { forwardRef } from 'react';
import {
  Pressable as RNPressable,
  type PressableProps as RNPressableProps,
  type View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { useSettingsStore } from '@/store/useSettingsStore';

const AnimatedPressable = Animated.createAnimatedComponent(RNPressable);

export type PressableProps = RNPressableProps & {
  /** Scale-down on press. Off for full-bleed surfaces like the card itself. */
  scaleOnPress?: boolean;
  haptic?: boolean;
};

/**
 * Every tappable thing in the app. Adds a spring press response, an optional
 * haptic tick, and a 44pt minimum touch target — the accessibility floor, and
 * the reason nothing here needs a hitSlop by hand.
 *
 * The press animation runs on shared values, so pressing causes no React
 * render.
 */
export const Pressable = forwardRef<View, PressableProps>(function Pressable(
  { scaleOnPress = true, haptic = false, onPressIn, onPressOut, style, ...rest },
  ref,
) {
  const scale = useSharedValue(1);
  const reduceMotion = useReducedMotion();
  // The learner's "Titreşim" setting wins over every component's wish for a tick.
  const hapticsOn = useSettingsStore((s) => s.haptics);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      ref={ref}
      hitSlop={8}
      onPressIn={(e) => {
        if (scaleOnPress && !reduceMotion) {
          scale.value = withSpring(0.97, { damping: 20, stiffness: 400 });
        }
        if (haptic && hapticsOn) {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.value = withSpring(1, { damping: 14, stiffness: 220 });
        onPressOut?.(e);
      }}
      style={[{ minHeight: 44, justifyContent: 'center' }, animatedStyle, style]}
      {...rest}
    />
  );
});
