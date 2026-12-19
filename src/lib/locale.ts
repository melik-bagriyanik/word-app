/**
 * Text normalisation for English lemmas typed or tapped by Turkish speakers
 * (plan §14).
 *
 * Plain `toLowerCase()` is locale-independent in JavaScript, so 'I' never
 * becomes 'ı' here — but Turkish input brings its own trap: 'İ'.toLowerCase()
 * is 'i' plus a combining dot (two code points), which then fails to match
 * 'i'. Every lookup by headword goes through `foldLemma`, never a bare
 * toLowerCase().
 */
export function foldLemma(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // combining marks, including İ's dot
    .replace(/ı/g, 'i')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

/** Turkish-aware alphabetical order for Turkish strings (ç after c, ğ after g, ı before i…). */
export function compareTr(a: string, b: string): number {
  return a.localeCompare(b, 'tr');
}
