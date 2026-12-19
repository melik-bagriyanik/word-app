import { StyleSheet, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { statusBadgeLabel, WordStatusBadge } from '@/components/browse/WordStatusBadge';
import { BookmarkMinus, Square, SquareCheck } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { WordImage } from '@/components/word/WordImage';
import type { SavedEntry } from '@/lib/savedList';
import { radius, screenPadding, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** How far a row slides to reveal "Kaldır"; past half of it, letting go unsaves. */
const ACTION_WIDTH = 96;
export const SAVED_THUMB = 52;

type Props = {
  entry: SavedEntry;
  now: number;
  selecting: boolean;
  selected: boolean;
  onOpen: () => void;
  onToggleSelect: () => void;
  /** A long press starts multi-select with this row picked. */
  onStartSelect: () => void;
  onUnsave: () => void;
};

/**
 * One saved word. Swipe left to unsave (the list offers an undo); in
 * multi-select mode a tap picks the row instead of opening it. Both swipe and
 * long press have accessibility actions, so neither gesture is required.
 */
export function SavedRow({ entry, now, selecting, selected, onOpen, onToggleSelect, onStartSelect, onUnsave }: Props) {
  const { c } = useTheme();
  const { word } = entry;
  const badge = { status: entry.status, dueAt: entry.dueAt, now, show: 'due' as const };

  return (
    <ReanimatedSwipeable
      enabled={!selecting}
      friction={1.5}
      overshootRight={false}
      rightThreshold={ACTION_WIDTH / 2}
      onSwipeableOpen={onUnsave}
      renderRightActions={() => (
        <View style={[styles.action, { backgroundColor: c.unknown }]}>
          <BookmarkMinus color={c.accentInk} size={20} strokeWidth={2} />
          <Text variant="caption" color="accentInk">
            Kaldır
          </Text>
        </View>
      )}>
      <Pressable
        onPress={selecting ? onToggleSelect : onOpen}
        onLongPress={selecting ? undefined : onStartSelect}
        delayLongPress={350}
        scaleOnPress={false}
        accessibilityRole={selecting ? 'checkbox' : 'button'}
        accessibilityState={selecting ? { checked: selected } : undefined}
        accessibilityLabel={`${word.word}, ${word.meaningTr}, ${statusBadgeLabel(badge)}`}
        accessibilityHint={selecting ? undefined : 'Kelimenin ayrıntılarını açar'}
        accessibilityActions={
          selecting
            ? undefined
            : [
                { name: 'unsave', label: 'Kaydedilenlerden çıkar' },
                { name: 'select', label: 'Seçmeye başla' },
              ]
        }
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'unsave') {
            onUnsave();
          } else if (event.nativeEvent.actionName === 'select') {
            onStartSelect();
          }
        }}
        style={[styles.row, { backgroundColor: selected ? c.surface2 : c.bg }]}>
        {selecting ? (
          selected ? (
            <SquareCheck color={c.accent} size={22} strokeWidth={2} />
          ) : (
            <Square color={c.text3} size={22} strokeWidth={1.75} />
          )
        ) : null}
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
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: screenPadding,
    paddingVertical: spacing[2],
  },
  thumb: { width: SAVED_THUMB, height: SAVED_THUMB, borderRadius: radius.thumb },
  text: { flex: 1 },
  action: {
    width: ACTION_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[1],
  },
});
