import type { PropsWithChildren, ReactNode } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { ChevronRight, type LucideIcon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** A titled group of rows, as in iOS Settings. */
export function Section({ title, footer, children }: PropsWithChildren<{ title: string; footer?: string }>) {
  const { c } = useTheme();
  return (
    <View style={styles.section}>
      <Text variant="label" color="text3" style={styles.sectionTitle}>
        {title}
      </Text>
      <View style={[styles.group, { backgroundColor: c.surface, borderColor: c.line }]}>{children}</View>
      {footer ? (
        <Text variant="caption" color="text3" style={styles.footer}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

type RowProps = {
  label: string;
  detail?: string;
  icon?: LucideIcon;
  onPress?: () => void;
  destructive?: boolean;
  accessory?: ReactNode;
  last?: boolean;
};

export function Row({ label, detail, icon: Icon, onPress, destructive = false, accessory, last = false }: RowProps) {
  const { c } = useTheme();
  const content = (
    <View style={[styles.row, !last && { borderBottomColor: c.line, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      {Icon ? <Icon color={destructive ? c.unknown : c.text2} size={20} /> : null}
      <View style={styles.rowText}>
        <Text variant="body" color={destructive ? 'unknown' : 'text'}>
          {label}
        </Text>
        {detail ? (
          <Text variant="caption" color="text3">
            {detail}
          </Text>
        ) : null}
      </View>
      {accessory ?? (onPress ? <ChevronRight color={c.text3} size={18} /> : null)}
    </View>
  );
  if (!onPress) {
    return content;
  }
  return (
    <Pressable onPress={onPress} scaleOnPress={false} accessibilityRole="button" accessibilityLabel={label}>
      {content}
    </Pressable>
  );
}

export function SwitchRow({
  label,
  detail,
  value,
  onChange,
  last,
}: {
  label: string;
  detail?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  last?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Row
      label={label}
      detail={detail}
      last={last}
      accessory={
        <Switch
          value={value}
          onValueChange={onChange}
          trackColor={{ true: c.accent, false: c.line }}
          accessibilityLabel={label}
        />
      }
    />
  );
}

/** A row whose control (chips, a picker) sits under its label. */
export function BlockRow({ label, detail, children, last = false }: PropsWithChildren<{ label: string; detail?: string; last?: boolean }>) {
  const { c } = useTheme();
  return (
    <View style={[styles.block, !last && { borderBottomColor: c.line, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <Text variant="body">{label}</Text>
      {detail ? (
        <Text variant="caption" color="text3">
          {detail}
        </Text>
      ) : null}
      <View style={styles.blockBody}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing[2] },
  sectionTitle: { paddingHorizontal: spacing[1] },
  group: { borderRadius: radius.control, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  footer: { paddingHorizontal: spacing[1] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    minHeight: 52,
  },
  rowText: { flex: 1, gap: spacing[1] },
  block: { paddingHorizontal: spacing[4], paddingVertical: spacing[4], gap: spacing[1] },
  blockBody: { marginTop: spacing[2] },
});
