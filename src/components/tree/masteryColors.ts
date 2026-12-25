import type { Mastery } from '@/lib/wordTree';
import { masteryRamp, type ColorScheme, type Colors } from '@/theme/tokens';

/** A leaf's or a bar segment's fill: the mastery ramp, and `line` for words not learning yet. */
export function masteryColors(c: Colors, scheme: ColorScheme): Record<Mastery, string> {
  const ramp = masteryRamp[scheme];
  return { learned: ramp.learned, review: ramp.review, learning: ramp.learning, unseen: c.line };
}
