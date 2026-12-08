import { StyleSheet } from 'react-native';

import { Volume2 } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { toggleSpeech, useIsSpeaking } from '@/services/speech';
import { radius } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  /** English text to read. */
  text: string;
  /** Identity of this sound, so the icon lights up only while *this* text plays. */
  speechKey: string;
  /** Screen-reader label, in Turkish. */
  label: string;
  size?: 'md' | 'sm';
};

/** Tap to hear the text in English; tap again while it plays to stop. */
export function SpeakButton({ text, speechKey, label, size = 'md' }: Props) {
  const { c } = useTheme();
  const speaking = useIsSpeaking(speechKey);
  const box = size === 'md' ? 44 : 36;

  return (
    <Pressable
      onPress={() => toggleSpeech(text, speechKey)}
      haptic
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: speaking }}
      style={[
        styles.base,
        {
          width: box,
          height: box,
          minHeight: box,
          backgroundColor: speaking ? c.accent : c.surface2,
        },
      ]}>
      <Volume2
        color={speaking ? c.accentInk : c.accent}
        size={size === 'md' ? 22 : 18}
        strokeWidth={2}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
