import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Text } from '@/components/ui/Text';
import { coverFor } from '@/lib/cover';
import { family } from '@/theme/fonts';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Word } from '@/types/word';

type Variant = 'card' | 'detail' | 'thumb';

type Props = {
  word: Word;
  variant?: Variant;
  style?: StyleProp<ViewStyle>;
};

/**
 * A word's picture: its photograph when it has one, otherwise — or when the
 * photo fails to load — the typographic cover (plan §9, tier C). The cover is
 * drawn on device from the word itself, so it costs no asset, works offline
 * and always looks intentional rather than broken.
 */
export function WordImage({ word, variant = 'card', style }: Props) {
  const { c } = useTheme();
  const [failed, setFailed] = useState(false);
  const url = word.imageUrl;

  return (
    <View style={[styles.root, { backgroundColor: c.surface2 }, style]}>
      {url && !failed ? (
        <Image
          source={{ uri: url }}
          recyclingKey={word.id}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={variant === 'thumb' ? 0 : 200}
          onError={() => setFailed(true)}
          accessibilityLabel={`${word.word} kelimesini anlatan fotoğraf`}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <WordCover word={word.word} variant={variant} />
      )}
    </View>
  );
}

function WordCover({ word, variant }: { word: string; variant: Variant }) {
  const cover = coverFor(word);
  const rad = (cover.angle * Math.PI) / 180;
  // The gradient axis through the centre of the box, at the cover's angle.
  const x1 = 0.5 - Math.cos(rad) / 2;
  const y1 = 0.5 - Math.sin(rad) / 2;
  const id = `cover-${variant}`;

  return (
    <View style={StyleSheet.absoluteFill} accessible accessibilityLabel={`${word} kelimesinin kapağı`}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1={x1} y1={y1} x2={1 - x1} y2={1 - y1}>
            <Stop offset="0" stopColor={cover.from} />
            <Stop offset="1" stopColor={cover.to} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
      {variant === 'thumb' ? (
        <View style={styles.thumbInitial}>
          <Text style={styles.initial}>{word.slice(0, 1)}</Text>
        </View>
      ) : (
        <View style={styles.coverWord}>
          <Text
            style={[styles.bigWord, variant === 'detail' && styles.bigWordDetail]}
            numberOfLines={1}
            adjustsFontSizeToFit>
            {word}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden' },
  coverWord: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing[5] },
  // Display type on the cover itself: the word is the picture.
  bigWord: {
    fontFamily: family.display,
    fontSize: 64,
    lineHeight: 72,
    letterSpacing: -1.6,
    color: 'rgba(255,255,255,0.92)',
  },
  bigWordDetail: { fontSize: 72, lineHeight: 80 },
  thumbInitial: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: family.display, fontSize: 24, lineHeight: 28, color: 'rgba(255,255,255,0.92)' },
});
