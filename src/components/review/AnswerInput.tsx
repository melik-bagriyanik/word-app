import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { ANSWER_AREA_HEIGHT } from '@/components/review/GradeButtons';
import { Button } from '@/components/ui/Button';
import { Check, Eye } from '@/components/ui/Icon';
import { family } from '@/theme/fonts';
import { radius, spacing } from '@/theme/tokens';
import { typography } from '@/theme/typography';
import { useTheme } from '@/theme/useTheme';

type Props = {
  onCheck: (typed: string) => void;
  /** Nothing comes to mind: show the answer without a guess. */
  onReveal: () => void;
};

/**
 * Recall first, in writing: the learner types the Turkish meaning and checks
 * it (src/srs/answerCheck.ts). Mounted once per card, so it starts empty and
 * focused, keyboard up. Autocorrect is off: it would "fix" a half-remembered
 * Turkish word into a different one and turn a near miss into a wrong one.
 */
export function AnswerInput({ onCheck, onReveal }: Props) {
  const { c } = useTheme();
  const [text, setText] = useState('');
  const ready = text.trim().length > 0;

  function submit() {
    if (ready) {
      onCheck(text);
    }
  }

  return (
    <View style={styles.root}>
      <TextInput
        value={text}
        onChangeText={setText}
        onSubmitEditing={submit}
        placeholder="Türkçe anlamını yaz"
        placeholderTextColor={c.text3}
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        autoComplete="off"
        returnKeyType="done"
        maxLength={80}
        accessibilityLabel="Türkçe anlamı"
        accessibilityHint="Yaz, sonra Kontrol et'e bas"
        style={[
          styles.input,
          typography.body,
          { fontFamily: family.body, color: c.text, backgroundColor: c.surface, borderColor: c.line },
        ]}
      />
      <View style={styles.row}>
        <View style={styles.cell}>
          <Button label="Cevabı göster" variant="secondary" icon={Eye} size="lg" fullWidth onPress={onReveal} />
        </View>
        <View style={styles.cell}>
          <Button label="Kontrol et" icon={Check} size="lg" fullWidth disabled={!ready} onPress={submit} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { height: ANSWER_AREA_HEIGHT, justifyContent: 'center', gap: spacing[3] },
  input: {
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    minHeight: 52,
  },
  row: { flexDirection: 'row', gap: spacing[3] },
  cell: { flex: 1 },
});
