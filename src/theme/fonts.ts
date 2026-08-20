import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { Geist_400Regular } from '@expo-google-fonts/geist/400Regular';
import { Geist_400Regular_Italic } from '@expo-google-fonts/geist/400Regular_Italic';
import { Geist_500Medium } from '@expo-google-fonts/geist/500Medium';
import { Geist_600SemiBold } from '@expo-google-fonts/geist/600SemiBold';
import { NotoSans_400Regular } from '@expo-google-fonts/noto-sans/400Regular';

/**
 * Six font files, imported by subpath so Metro bundles only these weights
 * rather than all eighteen each package ships.
 *
 * Three families, each with a job:
 *   Fraunces  — the headword. A serif makes the word feel like something worth
 *               learning rather than a UI label.
 *   Geist     — everything else: body, labels, numbers, buttons.
 *   Noto Sans — the IPA line, and nothing else. See the note below.
 *
 * Why a third family for IPA: neither Fraunces nor Geist contains the IPA
 * glyphs. Verified by reading their cmap tables — Geist is missing 15 of the 20
 * glyphs a real transcription needs (ɪ ʌ ʃ ʒ θ ɔ ɛ ɹ ɡ, the length mark and the
 * secondary stress mark), Fraunces 16, including the primary stress mark that
 * appears in almost every entry. Rendering /rɪˈlʌktənt/ in either one produces
 * tofu boxes on the card's most-read line. Noto Sans covers all twenty.
 *
 * Cost: ~616 kB for one weight, to render about forty distinct glyphs. Worth
 * subsetting to U+0250–02AF plus the handful outside that block in Phase 2,
 * which would cut it to roughly 15 kB. Not worth a build step today.
 */
export const fontMap = {
  Fraunces_600SemiBold,
  Geist_400Regular,
  Geist_400Regular_Italic,
  Geist_500Medium,
  Geist_600SemiBold,
  NotoSans_400Regular,
} as const;

/** Font family names, as registered by `useFonts(fontMap)`. */
export const family = {
  display: 'Fraunces_600SemiBold',
  body: 'Geist_400Regular',
  bodyItalic: 'Geist_400Regular_Italic',
  medium: 'Geist_500Medium',
  semibold: 'Geist_600SemiBold',
  ipa: 'NotoSans_400Regular',
} as const;
