import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CATEGORIES } from '@/constants/categories';
import { getAllWords } from '@/data/words';
import {
  branchCounts,
  countMastery,
  knownCount,
  layoutTree,
  leavesOf,
  masteryOf,
  rankBranches,
  TREE_VIEWBOX,
  type Mastery,
} from '@/lib/wordTree';
import type { WordStatus } from '@/types/srs';

type W = { id: string; tags: string[] };

const words: W[] = [
  { id: 'a', tags: ['food'] },
  { id: 'b', tags: ['food', 'home'] },
  { id: 'c', tags: ['home'] },
  { id: 'd', tags: ['home'] },
  { id: 'e', tags: ['travel'] },
];
const statuses = new Map<string, WordStatus>([
  ['a', 'learned'],
  ['b', 'review'],
  ['c', 'learning'],
  ['d', 'suspended'],
]);
const statusOf = (w: W) => statuses.get(w.id);

describe('word tree counts', () => {
  it('folds suspended and never-answered words into "not yet"', () => {
    assert.equal(masteryOf(undefined), 'unseen');
    assert.equal(masteryOf('new'), 'unseen');
    assert.equal(masteryOf('suspended'), 'unseen');
    assert.equal(masteryOf('review'), 'review');
  });

  it('count every word once overall, and once per branch it sits on', () => {
    const all = countMastery(words, statusOf);
    assert.deepEqual(all, { learned: 1, review: 1, learning: 1, unseen: 2, total: 5, suspended: 1 });
    assert.equal(knownCount(all), 2, 'learned and in review are known');

    const branches = branchCounts(words, (w) => w.tags, statusOf, ['home', 'food', 'travel', 'empty']);
    assert.deepEqual(
      branches.map((b) => [b.key, b.counts.total]),
      [
        ['home', 3],
        ['food', 2],
        ['travel', 1],
        ['empty', 0],
      ],
    );
    assert.equal(branches[0]!.counts.suspended, 1);
  });

  it('rank by the share known, then the share in progress, ties in the given order', () => {
    const branches = branchCounts(words, (w) => w.tags, statusOf, ['travel', 'home', 'food', 'empty']);
    assert.deepEqual(
      rankBranches(branches).map((b) => b.key),
      ['food', 'home', 'travel', 'empty'],
    );
  });

  it('put the strongest leaves first, so a cluster greens from the centre out', () => {
    const [home] = branchCounts(words, (w) => w.tags, statusOf, ['home']);
    assert.deepEqual(leavesOf(home!.counts), ['review', 'learning', 'unseen']);
  });
});

function assertSound(branchLeaves: Mastery[][]) {
  const layout = layoutTree(branchLeaves);
  assert.equal(layout.clusters.length, branchLeaves.length);
  layout.clusters.forEach((cluster, i) => {
    assert.equal(cluster.leaves.length, branchLeaves[i]!.length);
    assert.deepEqual(
      cluster.leaves.map((leaf) => leaf.mastery),
      branchLeaves[i],
    );
    for (const leaf of cluster.leaves) {
      assert.ok(Math.hypot(leaf.x - cluster.cx, leaf.y - cluster.cy) + layout.leafRx <= cluster.r + 1e-6);
      assert.ok(leaf.x - layout.leafRx >= 0 && leaf.x + layout.leafRx <= TREE_VIEWBOX.width, `leaf x ${leaf.x}`);
      assert.ok(leaf.y - layout.leafRx >= 0 && leaf.y + layout.leafRx <= TREE_VIEWBOX.height, `leaf y ${leaf.y}`);
    }
    for (let j = i + 1; j < layout.clusters.length; j += 1) {
      const other = layout.clusters[j]!;
      assert.ok(
        Math.hypot(cluster.cx - other.cx, cluster.cy - other.cy) >= cluster.r + other.r - 1e-6,
        `clusters ${i} and ${j} overlap`,
      );
    }
  });
  assert.ok(layout.trunk.topY < layout.trunk.baseY, 'the trunk grows up');
  assert.equal(layout.branches.length, branchLeaves.length);
  return layout;
}

describe('word tree layout', () => {
  const corpus = getAllWords();
  const real = branchCounts(
    corpus,
    (w) => w.categories ?? [],
    () => undefined,
    CATEGORIES.map((c) => c.slug),
  ).map((b) => leavesOf(b.counts));

  it('fits the real corpus: twelve clusters, no overlaps, every leaf inside the drawing', () => {
    const layout = assertSound(real);
    const leaves = layout.clusters.reduce((n, c) => n + c.leaves.length, 0);
    assert.equal(leaves, real.flat().length, 'a leaf for every word on every branch it sits on');
    assert.ok(layout.leafRx >= 3, `leaves big enough to see (rx ${layout.leafRx.toFixed(2)})`);
  });

  it('is deterministic, so a branch keeps its place as words are learned', () => {
    const later = real.map((leaves) => leaves.map((_, k) => (k < 5 ? 'learned' : 'unseen') as Mastery));
    const a = layoutTree(real);
    const b = layoutTree(later);
    assert.deepEqual(
      a.clusters.map((c) => [c.cx, c.cy, c.r]),
      b.clusters.map((c) => [c.cx, c.cy, c.r]),
    );
  });

  it('copes with one branch, and with a thirteenth', () => {
    assertSound([Array.from({ length: 7 }, () => 'unseen' as Mastery)]);
    assertSound([...real, ['learning', 'unseen', 'unseen']]);
  });
});
