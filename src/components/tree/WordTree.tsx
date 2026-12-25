import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

import { masteryColors } from '@/components/tree/masteryColors';
import { Pressable } from '@/components/ui/Pressable';
import {
  layoutTree,
  leavesOf,
  MASTERY_LABELS,
  MASTERY_ORDER,
  TREE_VIEWBOX,
  type LeafSpot,
  type MasteryCounts,
  type TreeLayout,
} from '@/lib/wordTree';
import { useTheme } from '@/theme/useTheme';

export type TreeBranchView = { key: string; name: string; counts: MasteryCounts };

type Props = {
  branches: readonly TreeBranchView[];
  /** The branch picked out, or null for the whole tree. */
  selected: string | null;
  onSelect: (key: string | null) => void;
};

/** A cluster is a target at least this wide, even a small one. */
const MIN_HIT = 44;
/** The other branches' leaves when one is picked out: emphasis, not removal. */
const DIMMED = 0.28;

const f = (n: number) => String(Math.round(n * 10) / 10);

/**
 * One cluster's leaves of one colour as a single path, so a cluster is at
 * most four paths rather than one element per word. Each leaf is two
 * quadratic curves between its tips; a quadratic bulges half as far as its
 * control point, hence the 2·ry.
 */
function leafPath(leaves: readonly LeafSpot[], rx: number, ry: number): string {
  return leaves
    .map((leaf) => {
      const t = (leaf.angle * Math.PI) / 180;
      const ux = Math.cos(t);
      const uy = Math.sin(t);
      const ax = leaf.x - rx * ux;
      const ay = leaf.y - rx * uy;
      const bx = leaf.x + rx * ux;
      const by = leaf.y + rx * uy;
      const px = -uy * 2 * ry;
      const py = ux * 2 * ry;
      return `M${f(ax)} ${f(ay)}Q${f(leaf.x + px)} ${f(leaf.y + py)} ${f(bx)} ${f(by)}Q${f(leaf.x - px)} ${f(leaf.y - py)} ${f(ax)} ${f(ay)}Z`;
    })
    .join('');
}

/** Tapered, with a little flare where it meets the ground. */
function trunkPath({ x, baseY, topY, baseWidth: bw, topWidth: tw }: TreeLayout['trunk']): string {
  const h = baseY - topY;
  return [
    `M${f(x - bw / 2)} ${f(baseY)}`,
    `C${f(x - bw * 0.22)} ${f(baseY - h * 0.25)} ${f(x - tw / 2)} ${f(topY + h * 0.4)} ${f(x - tw / 2)} ${f(topY)}`,
    `L${f(x + tw / 2)} ${f(topY)}`,
    `C${f(x + tw / 2)} ${f(topY + h * 0.4)} ${f(x + bw * 0.22)} ${f(baseY - h * 0.25)} ${f(x + bw / 2)} ${f(baseY)}`,
    'Z',
  ].join('');
}

/** "3 öğrenildi, 5 tekrarda, 2 öğreniliyor, 68 henüz değil", the parts at zero left out. */
export function describeCounts(counts: MasteryCounts): string {
  return MASTERY_ORDER.filter((m) => counts[m] > 0)
    .map((m) => `${counts[m]} ${MASTERY_LABELS[m].toLocaleLowerCase('tr')}`)
    .join(', ');
}

/**
 * The word tree: a branch per topic, a leaf per word, coloured by how far
 * along the word is (src/lib/wordTree.ts). The shape never changes as the
 * learner progresses; the leaves turn green, each cluster from its centre
 * out. Tapping a cluster picks its topic out and dims the rest.
 */
export function WordTree({ branches, selected, onSelect }: Props) {
  const { c, scheme } = useTheme();
  const colors = masteryColors(c, scheme);
  const [width, setWidth] = useState(0);

  const drawing = useMemo(() => {
    const layout = layoutTree(branches.map((b) => leavesOf(b.counts)));
    return {
      layout,
      clusters: layout.clusters.map((cluster) =>
        MASTERY_ORDER.map((mastery) => ({
          mastery,
          d: leafPath(
            cluster.leaves.filter((leaf) => leaf.mastery === mastery),
            layout.leafRx,
            layout.leafRy,
          ),
        })).filter((part) => part.d.length > 0),
      ),
      // Big clusters first, so a small one's target sits on top where they meet.
      hitOrder: layout.clusters.map((_, i) => i).sort((a, b) => layout.clusters[b]!.r - layout.clusters[a]!.r),
    };
  }, [branches]);

  const { layout } = drawing;
  const k = width / TREE_VIEWBOX.width;
  const picked = branches.findIndex((b) => b.key === selected);
  const leafCount = branches.reduce((n, b) => n + b.counts.total, 0);

  return (
    <View style={styles.root} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${TREE_VIEWBOX.width} ${TREE_VIEWBOX.height}`}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Kelime ağacı: ${branches.length} dal, ${leafCount} yaprak. Her yaprak bir kelime.`}>
        <Ellipse {...layout.ground} fill={c.surface2} />
        {/* A branch fades with its cluster, so a selection reads as one limb of the tree, not a web of lines. */}
        {layout.branches.map((branch, i) => (
          <Path
            key={branches[i]!.key}
            d={branch.path}
            stroke={c.text3}
            strokeWidth={branch.width}
            strokeLinecap="round"
            fill="none"
            opacity={picked >= 0 && picked !== i ? DIMMED : 1}
          />
        ))}
        <Path d={trunkPath(layout.trunk)} fill={c.text3} />
        {drawing.clusters.map((parts, i) => (
          <G key={branches[i]!.key} opacity={picked >= 0 && picked !== i ? DIMMED : 1}>
            {parts.map((part) => (
              <Path key={part.mastery} d={part.d} fill={colors[part.mastery]} />
            ))}
          </G>
        ))}
        {picked >= 0 ? (
          <Circle
            cx={layout.clusters[picked]!.cx}
            cy={layout.clusters[picked]!.cy}
            r={layout.clusters[picked]!.r + 3}
            stroke={c.text2}
            strokeWidth={1.5}
            fill="none"
          />
        ) : null}
      </Svg>

      {width > 0 ? (
        <>
          <Pressable
            scaleOnPress={false}
            accessible={false}
            onPress={() => onSelect(null)}
            style={StyleSheet.absoluteFill}
          />
          {drawing.hitOrder.map((i) => {
            const branch = branches[i]!;
            const cluster = layout.clusters[i]!;
            const size = Math.max(MIN_HIT, cluster.r * 2 * k);
            const isPicked = picked === i;
            return (
              <Pressable
                key={branch.key}
                scaleOnPress={false}
                onPress={() => onSelect(isPicked ? null : branch.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: isPicked }}
                accessibilityLabel={`${branch.name}: ${branch.counts.total} kelime. ${describeCounts(branch.counts)}.`}
                style={{
                  position: 'absolute',
                  left: cluster.cx * k - size / 2,
                  top: cluster.cy * k - size / 2,
                  width: size,
                  height: size,
                  borderRadius: size / 2,
                }}
              />
            );
          })}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: '100%', aspectRatio: TREE_VIEWBOX.width / TREE_VIEWBOX.height },
});
