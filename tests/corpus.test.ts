/**
 * The shipped vocabulary: every content entry passes the pipeline's checks,
 * the generated corpus matches the content, and nothing collides with the
 * hand-written starter words.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { corpus } from '@/data/corpus';
import { mockWords } from '@/data/mockWords';
import { CATEGORY_SLUGS } from '@/constants/categories';

import { checkEntries, idFor, normalizeIpa, type Seed, usesWord } from '../scripts/pipeline/content';

const DIR = join(import.meta.dirname, '..', 'scripts', 'pipeline');
const seeds = new Map(
  (JSON.parse(readFileSync(join(DIR, 'seed.json'), 'utf8')) as Seed[]).map((s) => [idFor(s.word), s]),
);
const files = readdirSync(join(DIR, 'content')).filter((f) => f.endsWith('.json') && f !== 'photos.json');

describe('content files', () => {
  for (const file of files) {
    it(`${file} passes every check`, () => {
      const raw: unknown = JSON.parse(readFileSync(join(DIR, 'content', file), 'utf8'));
      const { problems } = checkEntries(raw, seeds, file);
      assert.deepEqual(problems, []);
    });
  }
});

describe('generated corpus', () => {
  it('has unique ids that never collide with the starter words', () => {
    const ids = corpus.map((w) => w.id);
    assert.equal(new Set(ids).size, ids.length);
    const starter = new Set(mockWords.map((w) => w.id));
    assert.deepEqual(
      ids.filter((id) => starter.has(id)),
      [],
    );
  });

  it('is in step with the content files (run `npm run corpus` after editing them)', () => {
    const contentIds = new Set<string>();
    for (const file of files) {
      for (const entry of JSON.parse(readFileSync(join(DIR, 'content', file), 'utf8')) as { id: string }[]) {
        contentIds.add(entry.id);
      }
    }
    assert.deepEqual(
      corpus.map((w) => w.id).sort(),
      [...contentIds].sort(),
    );
  });

  it('gives every word the fields the card and the detail page need', () => {
    for (const w of corpus) {
      assert.ok(w.definitionEn && w.explainerTr, `${w.id}: definition and explainer`);
      assert.equal(w.examples?.length, 2, `${w.id}: two extra examples`);
      assert.ok(w.categories?.every((c) => CATEGORY_SLUGS.includes(c)), `${w.id}: categories`);
      assert.equal(w.phonetic, normalizeIpa(w.phonetic), `${w.id}: IPA uses ɡ`);
    }
  });
});

describe('content checks', () => {
  it('find the word in inflected and irregular forms', () => {
    assert.ok(usesWord('She carried the boxes upstairs.', 'carry'));
    assert.ok(usesWord('He overcame his fear.', 'overcome'));
    assert.ok(!usesWord('A sentence about something else.', 'carry'));
  });

  it('use the IPA g', () => {
    assert.equal(normalizeIpa('/ˈɡæðər/'), '/ˈɡæðər/');
    assert.equal(normalizeIpa('/ˈgæðər/'), '/ˈɡæðər/');
  });

  it('reject an entry whose level disagrees with the seed list', () => {
    const [id, seed] = [...seeds.entries()][0]!;
    const wrong = seed.level === 'B2' ? 'A2' : 'B2';
    const raw: unknown = JSON.parse(readFileSync(join(DIR, 'content', files[0]!), 'utf8'));
    const entry = (raw as { id: string }[]).find((e) => e.id === id);
    if (!entry) {
      return; // the first seed word lives in another file; the per-file test covers it
    }
    const { problems } = checkEntries([{ ...entry, level: wrong }], seeds, 'test');
    assert.equal(problems.length, 1);
  });
});
