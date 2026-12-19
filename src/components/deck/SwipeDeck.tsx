import * as Haptics from 'expo-haptics';
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { Text } from '@/components/ui/Text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/**
 * The card stack (plan §6, "Card interaction & motion").
 *
 *   drag     the front card follows the finger, rotating about a pivot below
 *            the card so it feels hinged, not spun
 *   overlay  BİLİYORUM / BİLMİYORUM and a tint fade in with distance
 *   commit   past 28% of the width or 800 px/s, it flies off along its
 *            velocity; a light haptic marks the threshold crossing
 *   return   below the threshold it springs back
 *   stack    two cards wait behind at 0.96 / 0.92, peeking 12 / 22 pt, and
 *            ease forward as the front card is dragged
 *
 * All of it runs on the UI thread: a drag writes shared values and causes no
 * React render. Only the commit crosses to JS, after the card has left.
 *
 * Cards are placed by absolute queue position against `top`, a UI-thread
 * copy of the front position. The commit advances `top` and re-centres the
 * drag in the same frame, so there is no moment where React's list and the
 * animation disagree about which card is in front.
 *
 * With reduce-motion on, a committed card fades instead of flying, and
 * nothing rotates. Answer buttons outside the deck call `swipe()`, so the
 * buttons and the gesture share one path.
 */

export type DeckItem = { key: string; position: number };

export type SwipeDeckHandle = {
  /** Fly the front card off as if swiped: 1 = right (know), -1 = left. */
  swipe: (direction: 1 | -1) => void;
};

type Props = {
  /** Up to three cards; the first is the front card. */
  items: readonly DeckItem[];
  /** Absolute position of the front card. */
  position: number;
  renderCard: (key: string) => ReactNode;
  onCommit: (direction: 1 | -1) => void;
  enabled?: boolean;
  haptics?: boolean;
  /** Which side the last undone card left by, so it can fly back in from there. */
  returnFrom?: 1 | -1;
};

const RETURN = { damping: 14, stiffness: 220 };
const COMMIT = { damping: 18, stiffness: 180, overshootClamping: true };
const PEEK = [0, 12, 22] as const;
const SCALE = [1, 0.96, 0.92] as const;

export const SwipeDeck = forwardRef<SwipeDeckHandle, Props>(function SwipeDeck(
  { items, position, renderCard, onCommit, enabled = true, haptics = true, returnFrom },
  ref,
) {
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const threshold = width * 0.28;

  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const fade = useSharedValue(1);
  const top = useSharedValue(position);
  const height = useSharedValue(0);
  const busy = useSharedValue(false);
  const crossed = useSharedValue(0);

  const commitRef = useRef(onCommit);
  commitRef.current = onCommit;
  const commit = (direction: number) => commitRef.current(direction > 0 ? 1 : -1);
  const tick = () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

  // JS moved the queue without a fly-off: an undo, or a rebuilt session.
  useLayoutEffect(() => {
    if (position < top.value && returnFrom && !reduceMotion) {
      x.value = withSequence(withTiming(returnFrom * width * 1.2, { duration: 0 }), withSpring(0, RETURN));
    }
    top.value = position;
  }, [position, returnFrom, reduceMotion, width, top, x]);

  function finish(direction: number) {
    'worklet';
    top.value = top.value + 1;
    x.value = 0;
    y.value = 0;
    fade.value = 1;
    busy.value = false;
    scheduleOnRN(commit, direction);
  }

  function fly(direction: number, velocity: number) {
    'worklet';
    busy.value = true;
    crossed.value = 0;
    if (reduceMotion) {
      fade.value = withTiming(0, { duration: 180 }, (done) => {
        if (done) {
          finish(direction);
        }
      });
      return;
    }
    y.value = withSpring(y.value + velocity * 0.02, COMMIT);
    x.value = withSpring(direction * width * 1.5, { ...COMMIT, velocity }, (done) => {
      if (done) {
        finish(direction);
      }
    });
  }

  useImperativeHandle(ref, () => ({
    swipe: (direction) => {
      if (items.length === 0) {
        return;
      }
      scheduleOnUI(() => {
        'worklet';
        if (!busy.value) {
          fly(direction, direction * 1200);
        }
      });
    },
  }));

  const pan = Gesture.Pan()
    .enabled(enabled && items.length > 0)
    .activeOffsetX([-10, 10])
    .failOffsetY([-16, 16])
    .onUpdate((e) => {
      if (busy.value) {
        return;
      }
      x.value = e.translationX;
      y.value = e.translationY * 0.2;
      const over = Math.abs(e.translationX) > threshold ? Math.sign(e.translationX) : 0;
      if (over !== crossed.value) {
        crossed.value = over;
        if (over !== 0 && haptics) {
          scheduleOnRN(tick);
        }
      }
    })
    .onEnd((e) => {
      if (busy.value) {
        return;
      }
      let direction = 0;
      if (Math.abs(x.value) > threshold) {
        direction = Math.sign(x.value);
      } else if (Math.abs(e.velocityX) > 800 && Math.sign(e.velocityX) !== -Math.sign(x.value)) {
        direction = Math.sign(e.velocityX);
      }
      crossed.value = 0;
      if (direction === 0) {
        x.value = withSpring(0, RETURN);
        y.value = withSpring(0, RETURN);
        return;
      }
      fly(direction, e.velocityX);
    });

  return (
    <GestureDetector gesture={pan}>
      <View
        style={styles.root}
        onLayout={(e) => {
          height.value = e.nativeEvent.layout.height;
        }}>
        {/* Back to front, so the front card is drawn last. */}
        {[...items].reverse().map((item) => (
          <DeckCard
            key={item.key}
            position={item.position}
            top={top}
            x={x}
            y={y}
            fade={fade}
            height={height}
            width={width}
            threshold={threshold}
            reduceMotion={reduceMotion}>
            {renderCard(item.key)}
          </DeckCard>
        ))}
      </View>
    </GestureDetector>
  );
});

type CardProps = {
  position: number;
  top: SharedValue<number>;
  x: SharedValue<number>;
  y: SharedValue<number>;
  fade: SharedValue<number>;
  height: SharedValue<number>;
  width: number;
  threshold: number;
  reduceMotion: boolean;
  children: ReactNode;
};

function DeckCard({ position, top, x, y, fade, height, width, threshold, reduceMotion, children }: CardProps) {
  const { c } = useTheme();

  const cardStyle = useAnimatedStyle(() => {
    const rel = position - top.value;
    const h = height.value;
    if (rel === 0) {
      const rotate = reduceMotion
        ? 0
        : interpolate(x.value, [-width / 2, width / 2], [-8, 8], Extrapolation.CLAMP);
      // Rotate about a point below the card: down, rotate, back up.
      const pivot = h * 0.9;
      return {
        zIndex: 3,
        opacity: fade.value,
        transform: [
          { translateX: x.value },
          { translateY: y.value + pivot },
          { rotate: `${rotate}deg` },
          { translateY: -pivot },
          { scale: 1 },
        ],
      };
    }
    if (rel < 0 || rel > 2) {
      // A card that just left (until React unmounts it), or one beyond the stack.
      return {
        zIndex: 0,
        opacity: 0,
        transform: [{ translateX: 0 }, { translateY: 0 }, { rotate: '0deg' }, { translateY: 0 }, { scale: 1 }],
      };
    }
    // Behind cards ease one step forward as the front card is dragged away.
    const drag = Math.min(1, Math.abs(x.value) / threshold);
    const scale = SCALE[rel]! + (SCALE[rel - 1]! - SCALE[rel]!) * drag;
    const peek = PEEK[rel]! + (PEEK[rel - 1]! - PEEK[rel]!) * drag;
    // Scaling shrinks the card about its centre; push it down by half the
    // shrink so its bottom edge peeks out by exactly `peek`.
    const translateY = peek + ((1 - scale) * h) / 2;
    return {
      zIndex: 3 - rel,
      opacity: 1,
      transform: [{ translateX: 0 }, { translateY }, { rotate: '0deg' }, { translateY: 0 }, { scale }],
    };
  });

  const knowStyle = useAnimatedStyle(() => ({
    opacity:
      position === top.value
        ? interpolate(x.value, [20, threshold], [0, 1], Extrapolation.CLAMP)
        : 0,
  }));
  const unknownStyle = useAnimatedStyle(() => ({
    opacity:
      position === top.value
        ? interpolate(-x.value, [20, threshold], [0, 1], Extrapolation.CLAMP)
        : 0,
  }));

  return (
    <Animated.View style={[styles.card, cardStyle]}>
      {children}
      <Animated.View pointerEvents="none" style={[styles.overlay, { backgroundColor: `${c.know}29` }, knowStyle]}>
        <View style={[styles.stamp, styles.stampLeft, { borderColor: c.know }]}>
          <Text variant="label" style={[styles.stampText, { color: c.know }]}>
            Biliyorum
          </Text>
        </View>
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[styles.overlay, { backgroundColor: `${c.unknown}29` }, unknownStyle]}>
        <View style={[styles.stamp, styles.stampRight, { borderColor: c.unknown }]}>
          <Text variant="label" style={[styles.stampText, { color: c.unknown }]}>
            Bilmiyorum
          </Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  card: { ...StyleSheet.absoluteFill, bottom: PEEK[2] },
  overlay: { ...StyleSheet.absoluteFill, borderRadius: radius.card },
  stamp: {
    position: 'absolute',
    top: spacing[6],
    borderWidth: 2,
    borderRadius: radius.thumb,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  stampLeft: { left: spacing[5], transform: [{ rotate: '-10deg' }] },
  stampRight: { right: spacing[5], transform: [{ rotate: '10deg' }] },
  stampText: { fontSize: 15, lineHeight: 18, letterSpacing: 1.8 },
});
