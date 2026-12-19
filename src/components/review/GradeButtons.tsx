import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Eye } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { useLive } from '@/db';
import { getUserWord } from '@/db/progress';
import { GRADE_LABELS, GRADES, intervalPreview } from '@/srs/reviewSession';
import { NEW_STATE } from '@/srs/scheduler';
import type { ColorToken } from '@/theme/tokens';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Grade } from '@/types/srs';

const TILE_HEIGHT = 64;

/**
 * The answer area keeps one height before and after the reveal, so the card
 * above it doesn't jump when the four grades replace the reveal button.
 */
export const ANSWER_AREA_HEIGHT = TILE_HEIGHT * 2 + spacing[3];

const TONES: Record<Grade, Extract<ColorToken, 'unknown' | 'learn' | 'know' | 'accent'>> = {
  0: 'unknown',
  1: 'learn',
  2: 'know',
  3: 'accent',
};

type Props = {
  wordId: string;
  onGrade: (grade: Grade) => void;
  haptics: boolean;
};

/**
 * Again / Hard / Good / Easy (plan §6, screen 8), two by two for the thumb.
 * Under each label, when the word would come back: a review is where the
 * extra signal is worth the extra tap, and seeing the interval is what makes
 * "Zor" and "Çok kolay" mean something.
 */
export function GradeButtons({ wordId, onGrade, haptics }: Props) {
  const { c } = useTheme();
  const previews = useLive(
    (sql) => {
      const now = Date.now();
      const state = getUserWord(sql, wordId) ?? NEW_STATE;
      return GRADES.map((grade) => intervalPreview(state, grade, now));
    },
    [wordId],
  );

  return (
    <Animated.View entering={FadeIn.duration(180)} style={styles.grid}>
      {[GRADES.slice(0, 2), GRADES.slice(2)].map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((grade) => (
            <Pressable
              key={grade}
              haptic={haptics}
              onPress={() => onGrade(grade)}
              accessibilityRole="button"
              accessibilityLabel={`${GRADE_LABELS[grade]}, sonraki tekrar ${previews[grade]}`}
              style={[styles.tile, { backgroundColor: c[TONES[grade]] }]}>
              <Text variant="button" color="accentInk" center>
                {GRADE_LABELS[grade]}
              </Text>
              <Text variant="caption" color="accentInk" center style={styles.interval}>
                {previews[grade]}
              </Text>
            </Pressable>
          ))}
        </View>
      ))}
    </Animated.View>
  );
}

/** Before the grades: recall first, then look. */
export function RevealButton({ onReveal, haptics }: { onReveal: () => void; haptics: boolean }) {
  const { c } = useTheme();

  return (
    <Pressable
      haptic={haptics}
      onPress={onReveal}
      accessibilityRole="button"
      accessibilityLabel="Cevabı göster"
      accessibilityHint="Türkçe anlamı ve dört cevap seçeneğini açar"
      style={[styles.reveal, { backgroundColor: c.surface2, borderColor: c.line }]}>
      <Eye color={c.accent} size={24} strokeWidth={2} />
      <Text variant="button" color="text">
        Cevabı göster
      </Text>
      <Text variant="caption" color="text3">
        Önce anlamını kendin hatırlamaya çalış
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { height: ANSWER_AREA_HEIGHT, gap: spacing[3] },
  row: { flex: 1, flexDirection: 'row', gap: spacing[3] },
  tile: {
    flex: 1,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[1],
    paddingHorizontal: spacing[2],
  },
  interval: { opacity: 0.85 },
  reveal: {
    height: ANSWER_AREA_HEIGHT,
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[1],
  },
});
