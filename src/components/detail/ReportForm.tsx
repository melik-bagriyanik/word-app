import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Text } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { db } from '@/db';
import { track } from '@/lib/analytics';
import { typography } from '@/theme/typography';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Stored as the key (stable for the review queue), shown as the label. */
export const REPORT_REASONS = [
  { key: 'wrong_translation', label: 'Yanlış çeviri' },
  { key: 'bad_example', label: 'Hatalı örnek' },
  { key: 'bad_image', label: 'Uygunsuz görsel' },
  { key: 'pronunciation', label: 'Telaffuz/IPA hatası' },
  { key: 'other', label: 'Diğer' },
] as const;

type ReasonKey = (typeof REPORT_REASONS)[number]['key'];

/** The server keeps up to 1000 characters; a note this long is already an essay. */
const NOTE_MAX = 500;

type Props = {
  wordId: string;
  onSent: () => void;
  onCancel: () => void;
};

/**
 * "Kelime bildir" (plan §14: the in-app report that feeds the native-speaker
 * review queue). A reason is required, the note is not. Stored locally and
 * pushed with the next sync, so it works offline.
 */
export function ReportForm({ wordId, onSent, onCancel }: Props) {
  const { c } = useTheme();
  const [reason, setReason] = useState<ReasonKey | null>(null);
  const [note, setNote] = useState('');

  function send() {
    if (reason === null) {
      return;
    }
    const trimmed = note.trim();
    db.report(wordId, reason, trimmed.length > 0 ? trimmed : null);
    track('word_reported', { wordId, reason, withNote: trimmed.length > 0 });
    showToast('Teşekkürler, inceleyeceğiz');
    onSent();
  }

  return (
    <View style={[styles.root, { backgroundColor: c.surface2, borderColor: c.line }]}>
      <Text variant="bodySm" color="text2">
        Bu kartta ne yanlış?
      </Text>
      <View style={styles.reasons} accessibilityRole="radiogroup">
        {REPORT_REASONS.map((r) => (
          <Chip
            key={r.key}
            label={r.label}
            tone="prose"
            selected={reason === r.key}
            onPress={() => setReason(r.key)}
          />
        ))}
      </View>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="İstersen ayrıntı yaz (isteğe bağlı)"
        placeholderTextColor={c.text3}
        multiline
        maxLength={NOTE_MAX}
        accessibilityLabel="Bildirim notu, isteğe bağlı"
        style={[
          typography.bodySm,
          styles.input,
          { color: c.text, backgroundColor: c.surface, borderColor: c.line },
        ]}
      />
      <View style={styles.buttons}>
        <View style={styles.grow}>
          <Button label="Vazgeç" variant="ghost" fullWidth onPress={onCancel} />
        </View>
        <View style={styles.grow}>
          <Button
            label="Gönder"
            fullWidth
            disabled={reason === null}
            accessibilityHint={reason === null ? 'Önce bir neden seç' : undefined}
            onPress={send}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing[3],
    padding: spacing[4],
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
  },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  input: {
    minHeight: 88,
    textAlignVertical: 'top',
    borderRadius: radius.thumb,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing[3],
    paddingTop: spacing[3],
    paddingBottom: spacing[3],
  },
  buttons: { flexDirection: 'row', gap: spacing[3] },
  grow: { flex: 1 },
});
