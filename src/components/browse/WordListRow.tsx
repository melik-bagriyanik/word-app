import { StyleSheet, View } from 'react-native';

import { statusBadgeLabel, WordStatusBadge } from '@/components/browse/WordStatusBadge';
import { Bookmark, BookmarkCheck } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { WordImage } from '@/components/word/WordImage';
import { radius, screenPadding, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { WordStatus } from '@/types/srs';
import type { Word } from '@/types/word';

type Props = {
  word: Word;
  status: WordStatus | null;
  dueAt: number | null;
  saved: boolean;
  now: number;
  onOpen: () => void;
  /** Absent for a notebook word, which can't be saved: the space stays, so the badges line up. */
  onToggleSave?: () => void;
  /** What the badge says: where the word is in learning (the default), or when it comes back. */
  show?: 'status' | 'due';
};

/** One word in a category or level list: thumb, word, meaning, where it stands, and a save toggle. */
export function WordListRow({ word, status, dueAt, saved, now, onOpen, onToggleSave, show = 'status' }: Props) {
  const { c } = useTheme();
  const badge = { status, dueAt, now, show };

  return (
    <View style={styles.root}>
      <Pressable
        onPress={onOpen}
        scaleOnPress={false}
        accessibilityRole="button"
        accessibilityLabel={`${word.word}, ${word.meaningTr}, ${statusBadgeLabel(badge)}`}
        accessibilityHint={word.source === 'notebook' ? 'Defterdeki kaydını açar' : 'Kelimenin ayrıntılarını açar'}
        style={styles.main}>
        <WordImage word={word} variant="thumb" style={styles.thumb} />
        <View style={styles.text}>
          <Text variant="heading" numberOfLines={1}>
            {word.word}
          </Text>
          <Text variant="bodySm" color="text2" numberOfLines={1}>
            {word.meaningTr}
          </Text>
        </View>
        <WordStatusBadge {...badge} />
      </Pressable>
      {onToggleSave ? (
        <Pressable
          onPress={onToggleSave}
          haptic
          accessibilityRole="button"
          accessibilityLabel={saved ? `${word.word}: kaydedilenlerden çıkar` : `${word.word}: kaydet`}
          accessibilityState={{ selected: saved }}
          style={styles.save}>
          {saved ? (
            <BookmarkCheck color={c.accent} size={22} strokeWidth={2} />
          ) : (
            <Bookmark color={c.text3} size={22} strokeWidth={1.75} />
          )}
        </Pressable>
      ) : (
        <View style={styles.save} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingLeft: screenPadding,
    paddingRight: spacing[2],
    paddingVertical: spacing[2],
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  thumb: { width: 52, height: 52, borderRadius: radius.thumb },
  text: { flex: 1 },
  save: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
