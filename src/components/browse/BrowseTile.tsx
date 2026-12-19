import { StyleSheet, View } from 'react-native';

import type { LucideIcon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import type { GroupProgress } from '@/lib/stats';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  title: string;
  /** A level's name under its code: "Orta". */
  subtitle?: string;
  /** A category's icon; a level tile shows its code in large type instead. */
  icon?: LucideIcon;
  progress: GroupProgress;
  onPress: () => void;
};

function countLine({ total, learned }: GroupProgress): string {
  if (total === 0) {
    return 'Henüz kelime yok';
  }
  return learned > 0 ? `${total} kelime · ${learned} öğrenildi` : `${total} kelime`;
}

/** A category or level on the browsing screen: what it is, how big, how far along. */
export function BrowseTile({ title, subtitle, icon: Icon, progress, onPress }: Props) {
  const { c } = useTheme();
  const line = countLine(progress);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${subtitle ? `${title}, ${subtitle}` : title}: ${line}`}
      style={[styles.tile, { backgroundColor: c.surface, borderColor: c.line }]}>
      {Icon ? (
        <View style={[styles.icon, { backgroundColor: c.surface2 }]}>
          <Icon color={c.accent} size={20} strokeWidth={1.75} />
        </View>
      ) : null}
      <View style={styles.copy}>
        <Text variant={Icon ? 'body' : 'title'} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="bodySm" color="text2" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
        <Text variant="caption" color="text3" numberOfLines={1}>
          {line}
        </Text>
      </View>
      <ProgressBar
        progress={progress.total > 0 ? progress.learned / progress.total : 0}
        tone="know"
        label={`${progress.total} kelimeden ${progress.learned} öğrenildi`}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    gap: spacing[3],
    padding: spacing[4],
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'flex-start',
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { gap: spacing[1] },
});
