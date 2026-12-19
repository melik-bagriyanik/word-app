import { StyleSheet, View } from 'react-native';

import {
  Bookmark,
  BookmarkCheck,
  CircleCheck,
  Pause,
  Play,
  type LucideIcon,
} from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { useSettingsStore } from '@/store/useSettingsStore';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { WordStatus } from '@/types/srs';

type Props = {
  saved: boolean;
  status: WordStatus;
  onToggleSave: () => void;
  onToggleLearned: () => void;
  onToggleSuspend: () => void;
};

/**
 * Save / learned / suspend (plan §6, screen 6), as three labelled tiles: a
 * third of the width is too narrow for an icon and a label side by side.
 * Each tile shows the word's state; pressing it again undoes it.
 */
export function DetailActions({ saved, status, onToggleSave, onToggleLearned, onToggleSuspend }: Props) {
  const learned = status === 'learned';
  const suspended = status === 'suspended';

  return (
    <View style={styles.row}>
      <ActionTile
        label={saved ? 'Kaydedildi' : 'Kaydet'}
        icon={saved ? BookmarkCheck : Bookmark}
        selected={saved}
        hint={saved ? 'Kaydedilenlerden çıkarır' : 'Kaydedilenlere ekler'}
        onPress={onToggleSave}
      />
      <ActionTile
        label={learned ? 'Öğrenildi' : 'Öğrendim'}
        icon={CircleCheck}
        selected={learned}
        hint={learned ? 'Kelimeyi tekrarlara geri alır' : 'Kelime artık tekrarlarda sorulmaz'}
        onPress={onToggleLearned}
      />
      <ActionTile
        label={suspended ? 'Askıdan çıkar' : 'Askıya al'}
        icon={suspended ? Play : Pause}
        selected={suspended}
        hint={suspended ? 'Kelime tekrarlarda yeniden çıkar' : 'Kelime sen geri alana kadar hiç sorulmaz'}
        onPress={onToggleSuspend}
      />
    </View>
  );
}

function ActionTile({
  label,
  icon: Icon,
  selected,
  hint,
  onPress,
}: {
  label: string;
  icon: LucideIcon;
  selected: boolean;
  hint: string;
  onPress: () => void;
}) {
  const { c } = useTheme();
  const haptics = useSettingsStore((s) => s.haptics);

  return (
    <Pressable
      haptic={haptics}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ selected }}
      style={[
        styles.tile,
        {
          backgroundColor: selected ? c.accent : c.surface2,
          borderColor: selected ? c.accent : c.line,
        },
      ]}>
      <Icon color={selected ? c.accentInk : c.accent} size={22} strokeWidth={2} />
      <Text variant="caption" color={selected ? 'accentInk' : 'text'} center numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing[2] },
  tile: {
    flex: 1,
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[1],
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[2],
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
