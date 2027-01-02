import type { Atlas } from "../atlas/types";
import { hashSeed } from "../lib/text";

/** Nineteen star colours, one per IELTS topic, tuned to glow on deep navy. */
export const TOPIC_COLORS = [
  "#f2c46d", "#ef8f6b", "#8fd0c8", "#9fb8ff", "#9be38f", "#ff9fa8", "#f7d9a8", "#c6a7ff", "#ffd36b", "#7fc4ff",
  "#ffb38a", "#86e0b5", "#d8c3a5", "#b5e48c", "#ffe6b0", "#ff8fc3", "#a8d8ff", "#ffcf7a", "#e0b0ff",
];

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** Deterministic pseudo-random numbers per word, so the galaxy looks the same everywhere. */
function rand(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface GalaxyLayout {
  n: number;
  positions: Float32Array;
  colors: Float32Array;
  seeds: Float32Array;
  topics: Uint16Array;
  ids: string[];
  index: Map<string, number>;
  /** Centre of each topic cluster, for floating labels. */
  topicCenters: [number, number, number][];
}

/**
 * A spiral galaxy: each IELTS topic owns an arm, easy words sit near the core and
 * the hardest at the rim, so learning visibly travels outward.
 */
export function layoutGalaxy(atlas: Atlas): GalaxyLayout {
  const words = atlas.words;
  const n = words.length;
  const positions = new Float32Array(n * 3);
  const colors = new Float32Array(n * 3);
  const seeds = new Float32Array(n);
  const topics = new Uint16Array(n);
  const arms = Math.max(1, atlas.topics.length);
  // Big topics get a wider arm so every arm has a similar star density.
  const counts = new Array(arms).fill(0);
  words.forEach((w) => counts[w.topic % arms]++);
  const avg = Math.max(1, n / arms);
  const sumX = new Float64Array(arms);
  const sumY = new Float64Array(arms);
  const sumZ = new Float64Array(arms);
  const topicCounts = new Uint32Array(arms);
  words.forEach((w, i) => {
    const r = rand(hashSeed(w.id));
    const gauss = () => (r() + r() + r() - 1.5) / 1.5;
    // 避开最中心空洞（从 0.22 起），让首单元和核心星簇清晰舒展
    const radius = 0.22 + (w.cefr / Math.max(1, atlas.cefr.length - 1)) * 0.62 + r() * 0.14;
    const t = w.topic % arms;
    topics[i] = t;
    const arm = (t / arms) * Math.PI * 2;
    const spread = Math.sqrt(Math.max(0.6, counts[t] / avg));
    const angle = arm + radius * 3.1 + gauss() * (0.06 + 0.035 / radius) * spread;
    const thick = 0.05 * (1 - radius * 0.55) * spread;
    const x = Math.cos(angle) * radius;
    const y = gauss() * thick;
    const z = Math.sin(angle) * radius;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    sumX[t] += x;
    sumY[t] += y;
    sumZ[t] += z;
    topicCounts[t]++;
    const [cr, cg, cb] = rgb(TOPIC_COLORS[t % TOPIC_COLORS.length]);
    colors.set([cr, cg, cb], i * 3);
    seeds[i] = r();
  });
  const mid = 0.56;
  return {
    n,
    positions,
    colors,
    seeds,
    topics,
    ids: words.map((w) => w.id),
    index: new Map(words.map((w, i) => [w.id, i])),
    topicCenters: atlas.topics.map((_, t) => {
      if (topicCounts[t] > 0) {
        return [sumX[t] / topicCounts[t], sumY[t] / topicCounts[t], sumZ[t] / topicCounts[t]] as [number, number, number];
      }
      const a = (t / arms) * Math.PI * 2 + mid * 3.1;
      return [Math.cos(a) * mid, 0, Math.sin(a) * mid] as [number, number, number];
    }),
  };
}

export interface FlyClusterTarget {
  tx: number;
  ty: number;
  tz: number;
  dist: number;
  starIndex: number;
  topicIndex: number;
  litCount: number;
  hasLit: boolean;
}

/**
 * 飞星目标选择：优先对准当前册已点亮星星最集中的星簇（连续点击可轮换不同星簇）；
 * 尚未点亮任何星时，轮换飞向真实星簇中心，绝不飞往空中心。
 */
export function pickFlyTarget(layout: GalaxyLayout, litIds: Iterable<string>, step = 0): FlyClusterTarget | null {
  if (!layout.n) return null;
  const P = layout.positions;
  const litByTopic = new Map<number, number[]>();
  const seen = new Set<number>();
  for (const id of litIds) {
    const idx = layout.index.get(id);
    if (idx === undefined || seen.has(idx)) continue;
    seen.add(idx);
    const t = layout.topics[idx];
    const bucket = litByTopic.get(t);
    if (bucket) bucket.push(idx);
    else litByTopic.set(t, [idx]);
  }

  const frameCluster = (topicIndex: number, focusStars: number[], hasLit: boolean): FlyClusterTarget => {
    // 若该星簇只点亮 1~2 颗星，用星簇全部星星的质心做轻度拉合，确保视野里有饱满星簇而非孤零零一片空
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (const i of focusStars) {
      cx += P[i * 3];
      cy += P[i * 3 + 1];
      cz += P[i * 3 + 2];
    }
    cx /= focusStars.length;
    cy /= focusStars.length;
    cz /= focusStars.length;
    if (focusStars.length < 3 && layout.topicCenters[topicIndex]) {
      const [tcx, tcy, tcz] = layout.topicCenters[topicIndex];
      cx = cx * 0.72 + tcx * 0.28;
      cy = cy * 0.72 + tcy * 0.28;
      cz = cz * 0.72 + tcz * 0.28;
    }
    // 找离质心最近的代表星，且计算星簇跨度决定舒适视距
    let starIndex = focusStars[0];
    let bestD2 = Infinity;
    let maxR = 0;
    for (const i of focusStars) {
      const dx = P[i * 3] - cx;
      const dy = P[i * 3 + 1] - cy;
      const dz = P[i * 3 + 2] - cz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        starIndex = i;
      }
      const r = Math.sqrt(d2);
      if (r > maxR) maxR = r;
    }
    const dist = Math.max(1.05, Math.min(1.42, 1.02 + maxR * 1.15));
    return { tx: cx, ty: cy, tz: cz, dist, starIndex, topicIndex, litCount: hasLit ? focusStars.length : 0, hasLit };
  };

  if (litByTopic.size > 0) {
    const clusters = [...litByTopic.entries()].sort((a, b) => b[1].length - a[1].length || a[0] - b[0]);
    const [topicIndex, stars] = clusters[Math.abs(step) % clusters.length];
    return frameCluster(topicIndex, stars, true);
  }

  // 本册暂无已点亮的星：按星簇轮换对准真实星簇
  const allByTopic = new Map<number, number[]>();
  for (let i = 0; i < layout.n; i++) {
    const t = layout.topics[i];
    const bucket = allByTopic.get(t);
    if (bucket) bucket.push(i);
    else allByTopic.set(t, [i]);
  }
  const clusters = [...allByTopic.entries()].sort((a, b) => a[0] - b[0]);
  const [topicIndex, stars] = clusters[Math.abs(step) % clusters.length];
  return frameCluster(topicIndex, stars, false);
}

/** 星座最多用几颗星 */
const CONSTELLATION_STARS = 7;
/** 星座里两颗星至少隔多远（星系半径约 1） */
const CONSTELLATION_GAP = 0.07;
/** 只在起点附近这么远的范围里挑，免得一条线横穿整个星系 */
const CONSTELLATION_REACH = 0.32;

/**
 * 一个单元连成的星座：从单元第一个词那颗星出发，取离它最近的几颗同单元的星，
 * 再按「每次连最近的下一颗」排成一笔画。返回星的下标，顺序就是连线顺序。
 */
export function constellationStars(layout: GalaxyLayout, unitIdx: number[]): number[] {
  if (!unitIdx.length) return [];
  const P = layout.positions;
  const d2 = (a: number, b: number) =>
    (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;
  const anchor = unitIdx[0];
  // 由近到远挑，和已挑的星都隔开一段距离，星座才舒展得开，不会挤成一团
  const near = [anchor];
  for (const i of [...unitIdx].sort((a, b) => d2(anchor, a) - d2(anchor, b))) {
    if (near.length >= CONSTELLATION_STARS || d2(anchor, i) > CONSTELLATION_REACH ** 2) break;
    if (near.every((j) => d2(i, j) >= CONSTELLATION_GAP ** 2)) near.push(i);
  }
  const path = [anchor];
  const left = new Set(near.filter((i) => i !== anchor));
  while (left.size) {
    const last = path[path.length - 1];
    let best = -1;
    for (const i of left) if (best < 0 || d2(last, i) < d2(last, best)) best = i;
    path.push(best);
    left.delete(best);
  }
  return path;
}
