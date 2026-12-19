import { StyleSheet, View } from 'react-native';

import type { LucideIcon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { radius, spacing, type ColorToken } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  icon: LucideIcon;
  /** The icon's colour; the number itself stays in the text colour. */
  tone?: ColorToken;
  value: string;
  label: string;
  /** A second line, e.g. the best streak under the current one. */
  caption?: string;
};

/** One headline number on the statistics screen. */
export function StatTile({ icon: Icon, tone = 'text2', value, label, caption }: Props) {
  const { c } = useTheme();

  return (
    <View
      style={[styles.tile, { backgroundColor: c.surface, borderColor: c.line }]}
      accessible
      accessibilityLabel={[`${label}: ${value}`, caption].filter(Boolean).join(', ')}>
      <Icon color={c[tone]} size={18} strokeWidth={2} />
      <Text variant="number" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text variant="caption" color="text3" numberOfLines={1}>
        {label}
      </Text>
      {caption ? (
        <Text variant="caption" color="text2" numberOfLines={1}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    gap: spacing[1],
    padding: spacing[4],
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
