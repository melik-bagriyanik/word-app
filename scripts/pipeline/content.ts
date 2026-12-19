/**
 * The corpus content format, and the checks every entry passes before it
 * reaches the app. Shared by the pipeline (run.ts) and the test suite, so a
 * broken entry fails `npm test` as well as `npm run corpus`.
 *
 * One entry per word, in scripts/pipeline/content/*.json. Hand-written or
 * written by Claude (run.ts --enrich), it is the same shape either way, and a
 * native speaker reviews it before release (plan §14).
 */
import { z } from 'zod';

import { CATEGORY_SLUGS } from '@/constants/categories';

export type PartOfSpeech = 'noun' | 'verb' | 'adjective' | 'adverb';
export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
export type Seed = { word: string; partOfSpeech: PartOfSpeech; level: Level };

const Example = z.object({ en: z.string().min(6).max(220), tr: z.string().min(4).max(260) });

export const ContentEntry = z.object({
  id: z.string().regex(/^[a-z]+(?:-[a-z]+)*$/),
  word: z.string().min(1).max(40),
  partOfSpeech: z.enum(['noun', 'verb', 'adjective', 'adverb']),
  level: z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']),
  phonetic: z.string().regex(/^\/[^/\s][^/]*\/$/, 'IPA between slashes'),
  meaningTr: z.string().min(2).max(90),
  definitionEn: z.string().min(10).max(220),
  example: z.string().min(6).max(220),
  exampleTr: z.string().min(4).max(260),
  examples: z.array(Example).length(2),
  synonyms: z.array(z.string().min(1).max(40)).max(5),
  antonyms: z.array(z.string().min(1).max(40)).max(5),
  explainerTr: z.string().min(20).max(450),
  categories: z
    .array(z.string())
    .min(1)
    .max(3)
    .refine((list) => list.every((c) => (CATEGORY_SLUGS as readonly string[]).includes(c)), 'unknown category'),
  /** For the photo step: a short stock-photo search. */
  imageQuery: z.string().min(3).max(80),
  /** The scene the photo should show, in a sentence; also guides the photo pick. */
  imageScene: z.string().min(10).max(400),
});

export type ContentEntry = z.infer<typeof ContentEntry>;

export function idFor(word: string): string {
  // en-US on purpose: under a Turkish locale 'I'.toLowerCase() becomes a dotless ı.
  return word.trim().toLocaleLowerCase('en-US').replace(/\s+/g, '-');
}

/**
 * IPA uses the script g (U+0261), which Noto Sans draws as IPA; a keyboard g
 * is the most common slip, and the two look alike only in some fonts.
 */
export function normalizeIpa(ipa: string): string {
  return ipa.replace(/g/g, 'ɡ').trim();
}

/** Inflected forms a stem check can't find (went, children, …). Extend as words need them. */
const IRREGULAR: Record<string, readonly string[]> = {
  become: ['became'],
  overcome: ['overcame'],
  forget: ['forgot', 'forgotten'],
  understand: ['understood'],
  withdraw: ['withdrew', 'withdrawn'],
  undertake: ['undertook', 'undertaken'],
  arise: ['arose', 'arisen'],
  choose: ['chose', 'chosen'],
  forgive: ['forgave', 'forgiven'],
  hide: ['hid', 'hidden'],
  lead: ['led'],
  seek: ['sought'],
  shake: ['shook', 'shaken'],
  steal: ['stole', 'stolen'],
  swear: ['swore', 'sworn'],
  tear: ['tore', 'torn'],
  bear: ['bore', 'borne'],
  feed: ['fed'],
  flee: ['fled'],
  bind: ['bound'],
  dig: ['dug'],
  hang: ['hung'],
  lay: ['laid'],
  spin: ['spun'],
  wind: ['wound'],
};

/** True when the sentence uses the headword in some form. */
export function usesWord(sentence: string, word: string): boolean {
  const text = sentence.toLocaleLowerCase('en-US');
  const lemma = word.toLocaleLowerCase('en-US');
  if (text.includes(lemma)) {
    return true;
  }
  // Regular inflection usually keeps all but the last letter or two (carry → carried, apply → applies).
  const stem = lemma.slice(0, Math.max(3, lemma.length - 2));
  if (text.includes(stem)) {
    return true;
  }
  return (IRREGULAR[lemma] ?? []).some((form) => new RegExp(`\\b${form}\\b`).test(text));
}

export type Problem = { id: string; message: string };

/**
 * Checks one file's entries against the seed list. Returns the entries that
 * pass, normalised, and a problem list for the rest.
 */
export function checkEntries(
  raw: unknown,
  seeds: ReadonlyMap<string, Seed>,
  file: string,
): { entries: ContentEntry[]; problems: Problem[] } {
  const problems: Problem[] = [];
  const entries: ContentEntry[] = [];
  if (!Array.isArray(raw)) {
    return { entries, problems: [{ id: file, message: 'not a JSON array' }] };
  }
  for (const [index, item] of raw.entries()) {
    const parsed = ContentEntry.safeParse(item);
    const label = (item as { id?: string } | null)?.id ?? `${file}[${index}]`;
    if (!parsed.success) {
      problems.push({
        id: label,
        message: parsed.error.issues.map((i) => `${i.path.join('.') || '(entry)'}: ${i.message}`).join('; '),
      });
      continue;
    }
    const entry = { ...parsed.data, phonetic: normalizeIpa(parsed.data.phonetic) };
    const seed = seeds.get(entry.id);
    const issues: string[] = [];
    if (entry.id !== idFor(entry.word)) {
      issues.push(`id should be ${idFor(entry.word)}`);
    }
    if (!seed) {
      issues.push('not in seed.json');
    } else {
      if (seed.partOfSpeech !== entry.partOfSpeech) {
        issues.push(`part of speech ${entry.partOfSpeech}, seed says ${seed.partOfSpeech}`);
      }
      if (seed.level !== entry.level) {
        issues.push(`level ${entry.level}, seed says ${seed.level}`);
      }
    }
    for (const sentence of [entry.example, ...entry.examples.map((e) => e.en)]) {
      if (!usesWord(sentence, entry.word)) {
        issues.push(`"${sentence}" doesn't use the word`);
      }
    }
    if (entry.synonyms.some((s) => idFor(s) === entry.id) || entry.antonyms.some((s) => idFor(s) === entry.id)) {
      issues.push('lists itself as a synonym or antonym');
    }
    if (issues.length > 0) {
      problems.push({ id: entry.id, message: issues.join('; ') });
      continue;
    }
    entries.push(entry);
  }
  return { entries, problems };
}

/** What a photo step found for a word; null = no photo shows it honestly (typographic cover). */
export type PhotoPick = {
  url: string;
  photographer: string;
  profile: string;
} | null;

/** The app's Word, as written into src/data/corpus.ts. */
export function toWord(entry: ContentEntry, photo: PhotoPick | undefined) {
  return {
    id: entry.id,
    word: entry.word,
    phonetic: entry.phonetic,
    partOfSpeech: entry.partOfSpeech,
    level: entry.level,
    meaningTr: entry.meaningTr,
    ...(photo ? { imageUrl: photo.url, imageCredit: { name: photo.photographer, url: photo.profile } } : {}),
    example: entry.example,
    exampleTr: entry.exampleTr,
    definitionEn: entry.definitionEn,
    examples: entry.examples,
    synonyms: entry.synonyms,
    antonyms: entry.antonyms,
    explainerTr: entry.explainerTr,
    categories: entry.categories,
  };
}
