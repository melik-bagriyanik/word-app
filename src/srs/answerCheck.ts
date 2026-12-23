/**
 * Checking a typed meaning against the card's: the review asks for the
 * Turkish meaning in writing before it shows it.
 *
 * A card's meaning is a comma-separated list of accepted senses, some with a
 * bracketed context: "(yemek) pişirmek, yemek yapmak". An answer counts when
 * it matches any sense, with or without the words in brackets, in any case,
 * and with or without Turkish letters (a keyboard without "ş" is not a wrong
 * answer). A verb may be typed without its auxiliary ("teslim" for "teslim
 * etmek") or as its stem ("kutla" for "kutlamak"). Several answers separated
 * by commas count when any of them does.
 *
 * A typo still counts, as "close", and the screen shows the right spelling:
 * one slip in an answer of five letters or more, two from ten. Shorter
 * answers must be exact — "kale" and "kare" are both words. Stems and
 * answers without the auxiliary must be exact too, so that a near miss on a
 * short stem ("kutlu" for "kutla") is not taken for the word.
 *
 * The verdict informs; the learner still grades the word. Pure, so
 * tests/answerCheck.test.ts pins the rules.
 */

export type AnswerVerdict = 'correct' | 'close' | 'wrong';

export type AnswerCheck = {
  verdict: AnswerVerdict;
  /** The sense the answer matched, as the card writes it; null when wrong. */
  matched: string | null;
};

const FOLD: Readonly<Record<string, string>> = {
  ç: 'c',
  ğ: 'g',
  ı: 'i',
  ö: 'o',
  ş: 's',
  ü: 'u',
  â: 'a',
  î: 'i',
  û: 'u',
};

/** Lower case, Turkish letters to their plain forms, punctuation and brackets gone, spaces collapsed. */
export function foldAnswer(text: string): string {
  return (
    text
      .toLowerCase()
      // "İ".toLowerCase() is "i" plus a combining dot.
      .replace(/\u0307/g, '')
      .replace(/[çğıöşüâîû]/g, (ch) => FOLD[ch] ?? ch)
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
  );
}

const SEPARATORS = /[,;/]/;

/** The ways one sense may be written: in full (typo-tolerant), and shortened (exact only). */
function formsOf(sense: string): { full: string[]; short: string[] } {
  const full = [...new Set([foldAnswer(sense.replace(/\([^)]*\)/g, ' ')), foldAnswer(sense)])].filter(
    (f) => f.length > 0,
  );
  const short = new Set<string>();
  for (const form of full) {
    const auxiliary = /^(.{3,}) (etmek|olmak)$/.exec(form);
    if (auxiliary) {
      short.add(auxiliary[1]!);
    }
    const verb = /^([a-z]{3,})m[ae]k$/.exec(form);
    if (verb) {
      short.add(verb[1]!);
    }
  }
  return { full, short: [...short] };
}

/** How many slips an answer may have and still be close. */
function tolerance(form: string): number {
  const letters = form.replace(/ /g, '').length;
  if (letters >= 10) {
    return 2;
  }
  return letters >= 5 ? 1 : 0;
}

/** Edit distance (insertions, deletions, substitutions), with an early way out past `limit`. */
export function editDistance(a: string, b: string, limit = Infinity): number {
  if (Math.abs(a.length - b.length) > limit) {
    return limit + 1;
  }
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + cost);
      current.push(value);
      best = Math.min(best, value);
    }
    if (best > limit) {
      return limit + 1;
    }
    previous = current;
  }
  return previous[b.length]!;
}

export function checkAnswer(typed: string, meaningTr: string): AnswerCheck {
  const answers = typed
    .split(SEPARATORS)
    .map(foldAnswer)
    .filter((a) => a.length > 0);
  if (answers.length === 0) {
    return { verdict: 'wrong', matched: null };
  }
  const senses = meaningTr
    .split(SEPARATORS)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  let close: string | null = null;
  for (const sense of senses) {
    const { full, short } = formsOf(sense);
    for (const answer of answers) {
      if (full.includes(answer) || short.includes(answer)) {
        return { verdict: 'correct', matched: sense };
      }
      if (close === null && full.some((form) => editDistance(answer, form, tolerance(form)) <= tolerance(form))) {
        close = sense;
      }
    }
  }
  return close === null ? { verdict: 'wrong', matched: null } : { verdict: 'close', matched: close };
}
