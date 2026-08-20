import { useEffect } from 'react';
import type { DimensionValue } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { radius } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  width?: DimensionValue;
  height?: number;
  round?: number;
};

/**
 * Loading placeholder. Shaped like the content it stands in for — never a
 * spinner in the middle of an empty screen.
 */
export function Skeleton({ width = '100%', height = 16, round = radius.thumb }: Props) {
  const { c } = useTheme();
  const pulse = useSharedValue(0.4);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (reduceMotion) {
      pulse.value = 0.55;
      return;
    }
    pulse.value = withRepeat(withTiming(0.85, { duration: 900 }), -1, true);
  }, [pulse, reduceMotion]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));

  return (
    <Animated.View
      accessible={false}
      style={[
        { width, height, borderRadius: round, backgroundColor: c.surface2 },
        animatedStyle,
      ]}
    />
  );
}
