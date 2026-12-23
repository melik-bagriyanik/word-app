import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { CircleCheck, CircleX, Eye, Undo2 } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import type { AnswerCheck } from '@/srs/answerCheck';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** One line's height, kept whether or not there is anything to say, so the card above never jumps. */
export const STATUS_HEIGHT = 44;

export type ReviewStatus =
  | { kind: 'empty' }
  /** After "Kontrol et" (`check` set) or "Cevabı göster" (`check` null). */
  | { kind: 'verdict'; typed: string; check: AnswerCheck | null }
  /** The previous card, just graded, with its undo — in the layout, not floating over the buttons. */
  | { kind: 'answered'; text: string; onUndo: () => void };

/** The line between the card and the answer controls. */
export function AnswerStatus({ status }: { status: ReviewStatus }) {
  const { c } = useTheme();

  if (status.kind === 'empty') {
    return <View style={styles.root} />;
  }

  if (status.kind === 'answered') {
    return (
      <Animated.View key={status.text} entering={FadeIn.duration(160)} style={styles.root}>
        <Text variant="bodySm" color="text2" numberOfLines={1} style={styles.grow}>
          {status.text}
        </Text>
        <Pressable
          onPress={status.onUndo}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Son cevabı geri al"
          style={styles.undo}>
          <Undo2 color={c.accent} size={16} strokeWidth={2} />
          <Text variant="button" color="accent">
            Geri al
          </Text>
        </Pressable>
      </Animated.View>
    );
  }

  const { check, typed } = status;
  const typedShown = typed.trim();
  let line: string;
  let tone: 'know' | 'unknown' | 'text2';
  if (check === null) {
    line = 'Cevap gösterildi. Ne kadar bildiğini seç.';
    tone = 'text2';
  } else if (check.verdict === 'correct') {
    line = 'Doğru!';
    tone = 'know';
  } else if (check.verdict === 'close') {
    line = `Neredeyse doğru · doğrusu “${check.matched ?? ''}”`;
    tone = 'know';
  } else {
    line = `Yanlış · senin cevabın “${typedShown}”`;
    tone = 'unknown';
  }
  const Icon = check === null ? Eye : check.verdict === 'wrong' ? CircleX : CircleCheck;

  return (
    <Animated.View
      entering={FadeIn.duration(160)}
      style={styles.root}
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={line}>
      <Icon color={c[tone]} size={20} strokeWidth={2} />
      <Text variant={check === null ? 'bodySm' : 'button'} color={tone} numberOfLines={2} style={styles.grow}>
        {line}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { height: STATUS_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  grow: { flex: 1 },
  undo: { minHeight: 0, flexDirection: 'row', alignItems: 'center', gap: spacing[1] },
});
