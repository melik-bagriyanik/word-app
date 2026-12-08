import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Modal, Pressable as RNPressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chip } from '@/components/ui/Chip';
import { Divider } from '@/components/ui/Divider';
import { X } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { SpeakButton } from '@/components/ui/SpeakButton';
import { Text } from '@/components/ui/Text';
import { partOfSpeechTr } from '@/constants/story';
import { shadows } from '@/theme/shadows';
import { radius, screenPadding, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Word } from '@/types/word';

/** The dimmed layer behind the sheet. The same in both schemes: it darkens whatever is beneath. */
const SCRIM = 'rgba(0, 0, 0, 0.55)';

/** Start the slide from below the fold; the exact value only has to exceed the sheet's height. */
const SLIDE_FROM = 600;

type Props = {
  /** The word to show; null closes the sheet. */
  word: Word | null;
  onClose: () => void;
};

/**
 * Word detail over the current screen — the story reader and the story pool
 * both use it, so the reader keeps its place instead of navigating away.
 *
 * Built on RN's Modal rather than a bottom-sheet library: one fixed height,
 * no snap points, no gestures to compose. The Modal fades the scrim in and
 * out; the sheet itself slides up on open.
 */
export function WordSheet({ word, onClose }: Props) {
  // Keep showing the last word while the Modal fades out, so the sheet doesn't
  // go blank mid-animation when `word` becomes null.
  const [shown, setShown] = useState<Word | null>(word);
  if (word !== null && word !== shown) {
    setShown(word);
  }

  return (
    <Modal
      visible={word !== null}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}>
      {shown ? <SheetBody word={shown} onClose={onClose} /> : null}
    </Modal>
  );
}

/** Mounted each time the Modal opens, which is what restarts the slide. */
function SheetBody({ word, onClose }: { word: Word; onClose: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const offset = useSharedValue(reduceMotion ? 0 : SLIDE_FROM);

  useEffect(() => {
    offset.value = withTiming(0, { duration: 280, easing: Easing.out(Easing.cubic) });
  }, [offset]);

  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }));

  return (
    <View style={styles.root}>
      <RNPressable
        style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM }]}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Kapat"
      />

      <Animated.View
        accessibilityViewIsModal
        style={[
          styles.sheet,
          shadows.sheet,
          {
            backgroundColor: c.surface,
            borderColor: c.line,
            paddingBottom: insets.bottom + spacing[5],
          },
          slide,
        ]}>
        <View style={[styles.grabber, { backgroundColor: c.line }]} />

        <View style={styles.topRow}>
          <View style={styles.chips}>
            <Chip label={word.level} />
            <Chip label={partOfSpeechTr[word.partOfSpeech]} />
          </View>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Kapat"
            style={[styles.close, { backgroundColor: c.surface2 }]}>
            <X color={c.text2} size={20} strokeWidth={2} />
          </Pressable>
        </View>

        <Image
          source={{ uri: word.imageUrl }}
          contentFit="cover"
          transition={150}
          accessibilityLabel={`${word.word} kelimesini anlatan fotoğraf`}
          style={[styles.image, { backgroundColor: c.surface2 }]}
        />

        <View style={styles.headRow}>
          <View style={styles.grow}>
            <Text variant="display" numberOfLines={1} adjustsFontSizeToFit>
              {word.word}
            </Text>
            <Text variant="ipa" color="text3">
              {word.phonetic}
            </Text>
          </View>
          <SpeakButton
            text={word.word}
            speechKey={`sheet-word:${word.id}`}
            label={`${word.word} kelimesinin telaffuzunu dinle`}
          />
        </View>

        <Text variant="body">{word.meaningTr}</Text>

        <Divider />

        <View style={styles.exampleRow}>
          <Text variant="example" style={styles.grow}>
            “{word.example}”
          </Text>
          <SpeakButton
            size="sm"
            text={word.example}
            speechKey={`sheet-example:${word.id}`}
            label="Örnek cümleyi dinle"
          />
        </View>
        <Text variant="bodySm" color="text2">
          {word.exampleTr}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    paddingHorizontal: screenPadding,
    paddingTop: spacing[2],
    gap: spacing[3],
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: radius.pill,
    marginBottom: spacing[1],
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chips: { flexDirection: 'row', gap: spacing[2] },
  close: {
    width: 36,
    height: 36,
    minHeight: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: { width: '100%', height: 168, borderRadius: radius.control },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  exampleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] },
  grow: { flex: 1 },
});
