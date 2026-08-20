import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/ui/Screen';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  title: string;
  /** What this screen is for, in one line. */
  note: string;
  /** Build-order step from the plan that implements it. */
  step: number;
};

/**
 * Temporary screen stub. Every route in the plan exists from step 1 so
 * navigation, deep links and typed routes can be verified before any feature
 * work lands. Each stub names the step that replaces it.
 */
export function Placeholder({ title, note, step }: Props) {
  const { c } = useTheme();

  return (
    <Screen>
      <View style={styles.root}>
        <Text style={[styles.title, { color: c.text }]}>{title}</Text>
        <Text style={[styles.note, { color: c.text2 }]}>{note}</Text>
        <View style={[styles.badge, { backgroundColor: c.surface2, borderColor: c.line }]}>
          <Text style={[styles.badgeText, { color: c.text3 }]}>ADIM {step}</Text>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing[3] },
  title: { fontSize: 26, fontWeight: '600', letterSpacing: -0.4 },
  note: { fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 300 },
  badge: {
    marginTop: spacing[2],
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  badgeText: { fontSize: 11, fontWeight: '500', letterSpacing: 1.2 },
});
