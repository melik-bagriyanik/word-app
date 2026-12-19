import { ScrollView, StyleSheet, View } from 'react-native';

import { Chip } from '@/components/ui/Chip';
import { getCategory, type CategorySlug } from '@/constants/categories';
import type { SavedFilter, SavedSort } from '@/lib/savedList';
import { screenPadding, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { CefrLevel } from '@/types/word';

type Props = {
  filter: SavedFilter;
  levels: readonly CefrLevel[];
  categories: readonly CategorySlug[];
  onChange: (next: SavedFilter) => void;
};

const SORTS: { value: SavedSort; label: string }[] = [
  { value: 'date', label: 'Son kaydedilen' },
  { value: 'az', label: 'A–Z' },
];

/**
 * Sort, then level and category filters. Only filters that would leave
 * something on screen are offered; tapping a selected filter clears it.
 */
export function SavedFilters({ filter, levels, categories, onChange }: Props) {
  const { c } = useTheme();
  const showLevels = levels.length > 1;
  const showCategories = categories.length > 1;

  return (
    <View style={styles.root}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {SORTS.map((s) => (
          <Chip
            key={s.value}
            label={s.label}
            selected={filter.sort === s.value}
            onPress={() => onChange({ ...filter, sort: s.value })}
          />
        ))}
        {showLevels ? <View style={[styles.rule, { backgroundColor: c.line }]} /> : null}
        {showLevels
          ? levels.map((level) => (
              <Chip
                key={level}
                label={level}
                selected={filter.level === level}
                onPress={() => onChange({ ...filter, level: filter.level === level ? null : level })}
              />
            ))
          : null}
      </ScrollView>
      {showCategories ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {categories.map((slug) => (
            <Chip
              key={slug}
              tone="prose"
              label={getCategory(slug)?.nameTr ?? slug}
              selected={filter.category === slug}
              onPress={() => onChange({ ...filter, category: filter.category === slug ? null : slug })}
            />
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing[2], paddingBottom: spacing[3] },
  row: { gap: spacing[2], paddingHorizontal: screenPadding, alignItems: 'center' },
  rule: { width: StyleSheet.hairlineWidth, height: spacing[5], marginHorizontal: spacing[1] },
});
