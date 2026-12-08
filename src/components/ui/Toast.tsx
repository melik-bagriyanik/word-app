import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/Text';
import { radius, screenPadding, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type ToastTone = 'neutral' | 'error';

type ToastMessage = {
  id: number;
  text: string;
  tone: ToastTone;
  /** Label for an inline action, e.g. the undo that follows every swipe. */
  actionLabel?: string;
  onAction?: () => void;
};

type Listener = (message: ToastMessage | null) => void;

const listeners = new Set<Listener>();
let counter = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

/**
 * Imperative because the callers are event handlers, not render paths: a failed
 * sync, a swipe that wants an undo. Deliberately not in a store — a toast is
 * transient and nothing should be able to read its state.
 */
export function showToast(
  text: string,
  options: { tone?: ToastTone; actionLabel?: string; onAction?: () => void; duration?: number } = {},
) {
  const message: ToastMessage = {
    id: ++counter,
    text,
    tone: options.tone ?? 'neutral',
    actionLabel: options.actionLabel,
    onAction: options.onAction,
  };

  listeners.forEach((l) => l(message));

  clearTimeout(timer);
  timer = setTimeout(() => listeners.forEach((l) => l(null)), options.duration ?? 4000);
}

/** Mounted once, in the root layout. */
export function ToastHost() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [message, setMessage] = useState<ToastMessage | null>(null);

  useEffect(() => {
    listeners.add(setMessage);
    return () => {
      listeners.delete(setMessage);
    };
  }, []);

  if (!message) {
    return null;
  }

  return (
    <Animated.View
      key={message.id}
      entering={FadeInDown.duration(220)}
      exiting={FadeOutDown.duration(180)}
      // Only the action is tappable. On tab screens the toast overlaps the
      // bottom edge of the deck's answer buttons; a tap there must still
      // reach the button, not die on the toast's body.
      pointerEvents="box-none"
      accessibilityLiveRegion="polite"
      style={[
        styles.root,
        {
          bottom: insets.bottom + spacing[5],
          backgroundColor: c.surface2,
          borderColor: message.tone === 'error' ? c.unknown : c.line,
        },
      ]}>
      {/* pointerEvents must be off on the message itself too: a touch that
          lands on it would otherwise bubble only to its ancestors, never to
          the sibling button underneath. */}
      <View pointerEvents="none" style={styles.text}>
        <Text variant="bodySm" color="text">
          {message.text}
        </Text>
      </View>
      {message.actionLabel ? (
        <Text
          variant="button"
          color="accent"
          onPress={() => {
            message.onAction?.();
            setMessage(null);
          }}>
          {message.actionLabel}
        </Text>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    left: screenPadding,
    right: screenPadding,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[4],
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
  },
  text: { flex: 1 },
});
