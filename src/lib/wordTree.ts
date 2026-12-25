import type { WordStatus } from '@/types/srs';

/**
 * The word tree (src/app/tree.tsx): every word is a leaf, every topic a
 * branch, and a leaf's colour says how far along the word is. The counts and
 * the geometry are computed here, purely, so both are tested in Node; the
 * screen only draws what this returns.
 */

// ─── Counts ───────────────────────────────────────────────────────────────────

/** A leaf's state. Suspended and never-answered words are both "not yet". */
export type Mastery = 'learned' | 'review' | 'learning' | 'unseen';

/** Strongest first: the legend, a bar's segments, and a cluster's leaves from its centre out. */
export const MASTERY_ORDER: readonly Mastery[] = ['learned', 'review', 'learning', 'unseen'];

export const MASTERY_LABELS: Record<Mastery, string> = {
  learned: 'Öğrenildi',
  review: 'Tekrarda',
  learning: 'Öğreniliyor',
  unseen: 'Henüz değil',
};

export function masteryOf(status: WordStatus | undefined): Mastery {
  return status === 'learned' || status === 'review' || status === 'learning' ? status : 'unseen';
}

export type MasteryCounts = Record<Mastery, number> & {
  total: number;
  /** Of `unseen`, the words set aside by hand ("Askıya al"). */
  suspended: number;
};

export function emptyCounts(): MasteryCounts {
  return { learned: 0, review: 0, learning: 0, unseen: 0, total: 0, suspended: 0 };
}

/**
 * "Biliyorsun": recalled on several days already. A word in review has come
 * back right at least three times; a learned one has a gap of weeks.
 */
export function knownCount(c: MasteryCounts): number {
  return c.learned + c.review;
}

function tallyInto(counts: MasteryCounts, status: WordStatus | undefined): void {
  counts[masteryOf(status)] += 1;
  counts.total += 1;
  if (status === 'suspended') {
    counts.suspended += 1;
  }
}

/** Every word once. */
export function countMastery<W>(
  words: readonly W[],
  statusOf: (word: W) => WordStatus | undefined,
): MasteryCounts {
  const counts = emptyCounts();
  for (const word of words) {
    tallyInto(counts, statusOf(word));
  }
  return counts;
}

export type TreeBranch<K> = { key: K; counts: MasteryCounts };

/** One branch per key, in the order given. A word in two topics is a leaf on both branches. */
export function branchCounts<W, K>(
  words: readonly W[],
  keysOf: (word: W) => readonly K[],
  statusOf: (word: W) => WordStatus | undefined,
  keys: readonly K[],
): TreeBranch<K>[] {
  const byKey = new Map(keys.map((key) => [key, emptyCounts()]));
  for (const word of words) {
    const status = statusOf(word);
    for (const key of keysOf(word)) {
      const counts = byKey.get(key);
      if (counts) {
        tallyInto(counts, status);
      }
    }
  }
  return keys.map((key) => ({ key, counts: byKey.get(key)! }));
}

function share(part: number, whole: number): number {
  return whole > 0 ? part / whole : 0;
}

/** Best known first: by the share known, then the share in progress; a tie keeps the given order. */
export function rankBranches<K>(branches: readonly TreeBranch<K>[]): TreeBranch<K>[] {
  return branches
    .map((branch, i) => ({ branch, i }))
    .sort(
      (a, b) =>
        share(knownCount(b.branch.counts), b.branch.counts.total) -
          share(knownCount(a.branch.counts), a.branch.counts.total) ||
        share(b.branch.counts.learning, b.branch.counts.total) -
          share(a.branch.counts.learning, a.branch.counts.total) ||
        a.i - b.i,
    )
    .map(({ branch }) => branch);
}

/** A branch's leaves, strongest first: a cluster turns green from its centre outwards. */
export function leavesOf(counts: MasteryCounts): Mastery[] {
  return MASTERY_ORDER.flatMap((m) => Array.from({ length: counts[m] }, () => m));
}

// ─── Geometry ─────────────────────────────────────────────────────────────────

/** The drawing's own units; the screen scales the whole tree to its width. */
export const TREE_VIEWBOX = { width: 360, height: 330 } as const;

const MARGIN = 8;
/** The crown sits above this line; below it are the trunk and the ground. */
const CROWN_BOTTOM = 244;
const GROUND_Y = 318;
/** Space between two clusters, in leaf spacings. */
const CLUSTER_GAP = 1.2;
/** A leaf reaches this far past its spiral point, in leaf spacings (LEAF_RX, plus a hair). */
const LEAF_REACH = 1;
/**
 * Leaf half-axes, in leaf spacings. Vogel's spiral puts one point per π
 * square spacings, about 1.8 apart, so leaves this size cover half the crown.
 */
const LEAF_RX = 0.9;
const LEAF_RY = 0.55;
/** Wider than tall, and flatter underneath where the trunk comes up. */
const Y_WEIGHT = 1.5;
const BELOW_WEIGHT = 1.3;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export type LeafSpot = { x: number; y: number; /** Degrees, for the leaf's long axis. */ angle: number; mastery: Mastery };

export type ClusterSpot = { cx: number; cy: number; r: number; leaves: LeafSpot[] };

export type TreeLayout = {
  /** In the order of the branches given. */
  clusters: ClusterSpot[];
  /** Half-axes of a leaf ellipse. */
  leafRx: number;
  leafRy: number;
  trunk: { x: number; baseY: number; topY: number; baseWidth: number; topWidth: number };
  /** Branch strokes, in the order of the clusters. */
  branches: { path: string; width: number }[];
  ground: { cx: number; cy: number; rx: number; ry: number };
};

type Circle = { x: number; y: number; r: number };

/** The points at `ra` from `a` and `rb` from `b`: where a new circle can touch both. */
function touching(a: Circle, b: Circle, ra: number, rb: number): { x: number; y: number }[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d === 0 || d > ra + rb || d < Math.abs(ra - rb)) {
    return [];
  }
  const along = (ra * ra - rb * rb + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, ra * ra - along * along));
  const mx = a.x + (along * dx) / d;
  const my = a.y + (along * dy) / d;
  return [
    { x: mx - (h * dy) / d, y: my + (h * dx) / d },
    { x: mx + (h * dy) / d, y: my - (h * dx) / d },
  ];
}

/**
 * Greedy circle packing, largest first: each circle goes to the free spot
 * touching one or two placed circles that is nearest the centre, with height
 * (and most of all depth below the centre) costing more than width. The
 * result is a wide, round crown. Deterministic: the same sizes always give
 * the same tree, so a branch keeps its place as the learner progresses.
 */
function packCrown(radii: readonly number[]): Circle[] {
  const order = radii.map((r, i) => ({ r, i })).sort((a, b) => b.r - a.r || a.i - b.i);
  const placed: (Circle & { i: number })[] = [];

  for (const { r, i } of order) {
    if (placed.length === 0) {
      placed.push({ x: 0, y: 0, r, i });
      continue;
    }
    let best: { x: number; y: number } | null = null;
    let bestCost = Infinity;
    const consider = (x: number, y: number) => {
      for (const p of placed) {
        if (Math.hypot(x - p.x, y - p.y) < p.r + r + CLUSTER_GAP - 1e-9) {
          return;
        }
      }
      const below = y > 0 ? y * BELOW_WEIGHT : 0;
      const cost = x * x + (y * Y_WEIGHT) ** 2 + below * below;
      if (cost < bestCost - 1e-9) {
        bestCost = cost;
        best = { x, y };
      }
    };
    for (const p of placed) {
      for (let step = 0; step < 48; step += 1) {
        const t = (step / 48) * 2 * Math.PI;
        const d = p.r + r + CLUSTER_GAP;
        consider(p.x + d * Math.cos(t), p.y + d * Math.sin(t));
      }
    }
    for (let m = 0; m < placed.length; m += 1) {
      for (let n = m + 1; n < placed.length; n += 1) {
        const a = placed[m]!;
        const b = placed[n]!;
        for (const spot of touching(a, b, a.r + r + CLUSTER_GAP, b.r + r + CLUSTER_GAP)) {
          consider(spot.x, spot.y);
        }
      }
    }
    // A circle touching one placed circle always has a free spot on the far side.
    const spot: { x: number; y: number } = best ?? { x: 0, y: 0 };
    placed.push({ x: spot.x, y: spot.y, r, i });
  }

  return radii.map((_, i) => placed.find((p) => p.i === i)!);
}

/** Radius of a cluster of `n` leaves, in leaf spacings: Vogel's spiral fills a disc of about √n. */
function clusterRadius(n: number): number {
  return Math.sqrt(Math.max(1, n)) + LEAF_REACH;
}

/**
 * Lays out a tree for branches of the given leaves (each in `leavesOf`
 * order). Every cluster is a sunflower spiral (Vogel's model, the golden
 * angle), so leaves sit evenly at one density whatever the branch's size,
 * and a cluster's area is in proportion to its words.
 */
export function layoutTree(branchLeaves: readonly (readonly Mastery[])[]): TreeLayout {
  const radii = branchLeaves.map((leaves) => clusterRadius(leaves.length));
  const circles = packCrown(radii);

  const minX = Math.min(...circles.map((c) => c.x - c.r));
  const maxX = Math.max(...circles.map((c) => c.x + c.r));
  const minY = Math.min(...circles.map((c) => c.y - c.r));
  const maxY = Math.max(...circles.map((c) => c.y + c.r));
  const width = TREE_VIEWBOX.width - 2 * MARGIN;
  const height = CROWN_BOTTOM - MARGIN;
  // One leaf spacing, in viewBox units. Capped so a sparse tree isn't drawn with huge leaves.
  const s = Math.min(width / (maxX - minX), height / (maxY - minY), 11);
  const midX = TREE_VIEWBOX.width / 2;
  const ox = midX - (s * (minX + maxX)) / 2;
  const oy = MARGIN + height / 2 - (s * (minY + maxY)) / 2;

  const clusters: ClusterSpot[] = circles.map((circle, b) => {
    const cx = ox + s * circle.x;
    const cy = oy + s * circle.y;
    const leaves = branchLeaves[b]!.map((mastery, k) => {
      const rho = s * Math.sqrt(k + 0.5);
      const theta = k * GOLDEN_ANGLE;
      return {
        x: cx + rho * Math.cos(theta),
        y: cy + rho * Math.sin(theta),
        // Along the radius, turned a little: a swirl rather than a starburst.
        angle: ((theta * 180) / Math.PI + 30) % 360,
        mastery,
      };
    });
    return { cx, cy, r: s * circle.r, leaves };
  });

  const crownBottom = oy + s * maxY;
  const crownCentreY = oy + (s * (minY + maxY)) / 2;
  const fork = { x: midX, y: crownCentreY + (crownBottom - crownCentreY) * 0.45 };
  const trunk = { x: midX, baseY: GROUND_Y, topY: fork.y, baseWidth: 20, topWidth: 8 };
  const largest = Math.max(...branchLeaves.map((leaves) => leaves.length), 1);

  const branches = clusters.map((cluster, b) => {
    // A gentle rise: out from the fork first, then up into the cluster.
    const c1x = fork.x + (cluster.cx - fork.x) * 0.35;
    const c1y = fork.y - Math.abs(cluster.cx - fork.x) * 0.08;
    const c2x = fork.x + (cluster.cx - fork.x) * 0.8;
    const c2y = fork.y + (cluster.cy - fork.y) * 0.65;
    const r = (n: number) => Math.round(n * 10) / 10;
    return {
      path: `M${r(fork.x)} ${r(fork.y)} C${r(c1x)} ${r(c1y)} ${r(c2x)} ${r(c2y)} ${r(cluster.cx)} ${r(cluster.cy)}`,
      width: 1.4 + 3.2 * Math.sqrt(branchLeaves[b]!.length / largest),
    };
  });

  return {
    clusters,
    leafRx: s * LEAF_RX,
    leafRy: s * LEAF_RY,
    trunk,
    branches,
    ground: { cx: midX, cy: GROUND_Y + 2, rx: Math.min(130, (maxX - minX) * s * 0.4), ry: 6 },
  };
}
