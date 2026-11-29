/**
 * The Course Designer's engine: turns a few settings per hole (par, length, dogleg, fairway,
 * green, hazards, trees) into a real HoleDef the round scene plays like any other course.
 *
 * Holes are built, not drawn, so every hole is playable by construction: the tee is clear,
 * the green sits at the end of the centerline inside the corridor, the pin is on the green,
 * and no hazard covers the tee, the green or the pin (tests/resortCourse.test.ts checks it).
 * Pure and deterministic: the same settings always build the same hole.
 */
import { makeTree, treeLines, type CourseDef, type HoleDef, type Shape, type TreeDef, type TreeKind, type BackdropId } from '../golf/course';
import { add, clamp, DEG, distToPolyline, hashString, inEllipse, norm, pointAlongPolyline, polylineLength, rng, scale, sub, type Ellipse, type Vec2 } from '../golf/math';

export type Par = 3 | 4 | 5;
export type FairwayWidth = 'narrow' | 'normal' | 'wide';
export type GreenSize = 'small' | 'medium' | 'large';
export type GreenSlope = 'flat' | 'gentle' | 'tricky';
export type WaterKind = 'none' | 'pond' | 'creek' | 'lake_left' | 'lake_right';
export type TreeCover = 'none' | 'sparse' | 'lined';

export interface HoleSpec {
  name: string;
  par: Par;
  /** Yards from the tee to the middle of the green. */
  length: number;
  /** -2 (hard left) .. 2 (hard right); 0 is straight. Par 3s are always straight. */
  dogleg: number;
  fairway: FairwayWidth;
  green: GreenSize;
  slope: GreenSlope;
  /** Downhill direction on the green, 0..7 (0 = toward the tee, then clockwise in 45° steps). */
  slopeDir: number;
  fairwayBunkers: number;
  greenBunkers: number;
  water: WaterKind;
  trees: TreeCover;
  treeKind: TreeKind;
  /** Pin position on the green, each -1..1 (fractions of the usable green). */
  pin: { x: number; y: number };
}

export interface ResortCourseSpec {
  v: 1;
  name: string;
  backdrop: BackdropId;
  holes: HoleSpec[];
}

export const RESORT_COURSE_ID = 'course_ryans_resort';
export const MAX_HOLES = 9;
export const LENGTHS: Record<Par, [number, number]> = { 3: [90, 250], 4: [260, 480], 5: [450, 620] };
export const FAIRWAY_HW: Record<FairwayWidth, number> = { narrow: 12, normal: 17, wide: 23 };
export const GREEN_R: Record<GreenSize, [number, number]> = { small: [10, 8.5], medium: [13, 11], large: [16, 13.5] };
const SLOPE_MAG: Record<GreenSlope, number> = { flat: 0.05, gentle: 0.18, tricky: 0.34 };
const CORRIDOR = 50;

const PARS = [3, 4, 5] as const;
const pick = <T extends string>(v: unknown, opts: readonly T[], d: T): T => (opts.includes(v as T) ? (v as T) : d);
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : d);

/** Any stored value -> a valid spec (old or edited saves can never break a round). */
export function cleanHole(raw: Partial<HoleSpec> | null | undefined, i: number): HoleSpec {
  const r = raw ?? {};
  const par = (PARS as readonly number[]).includes(r.par as number) ? (r.par as Par) : 4;
  const [lo, hi] = LENGTHS[par];
  return {
    name: typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 28) : `Hole ${i + 1}`,
    par,
    length: Math.round(num(r.length, lo, hi, Math.round((lo + hi) / 2))),
    dogleg: par === 3 ? 0 : Math.round(num(r.dogleg, -2, 2, 0)),
    fairway: pick(r.fairway, ['narrow', 'normal', 'wide'], 'normal'),
    green: pick(r.green, ['small', 'medium', 'large'], 'medium'),
    slope: pick(r.slope, ['flat', 'gentle', 'tricky'], 'gentle'),
    slopeDir: Math.round(num(r.slopeDir, 0, 7, 0)),
    fairwayBunkers: par === 3 ? 0 : Math.round(num(r.fairwayBunkers, 0, 3, 1)),
    greenBunkers: Math.round(num(r.greenBunkers, 0, 3, 1)),
    water: pick(r.water, ['none', 'pond', 'creek', 'lake_left', 'lake_right'], 'none'),
    trees: pick(r.trees, ['none', 'sparse', 'lined'], 'lined'),
    treeKind: pick(r.treeKind, ['palm', 'eucalyptus', 'pine'], 'palm'),
    pin: { x: num(r.pin?.x, -1, 1, 0), y: num(r.pin?.y, -1, 1, 0) },
  };
}

export function cleanCourse(raw: unknown): ResortCourseSpec {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ResortCourseSpec>;
  const holes = Array.isArray(r.holes) && r.holes.length ? r.holes.slice(0, MAX_HOLES) : DEFAULT_COURSE.holes;
  return {
    v: 1,
    name: typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 32) : DEFAULT_COURSE.name,
    backdrop: pick(r.backdrop, ['coast', 'city', 'mountains'], 'mountains'),
    holes: holes.map((h, i) => cleanHole(h, i)),
  };
}

const h = (name: string, par: Par, length: number, rest: Partial<HoleSpec> = {}): HoleSpec => cleanHole({ name, par, length, ...rest }, 0);

/** The nine holes the deed comes with: a fair, varied par 36 to start editing from. */
export const DEFAULT_COURSE: ResortCourseSpec = {
  v: 1,
  name: 'The Back Nine',
  backdrop: 'mountains',
  holes: [
    h('The Valet', 4, 360, { dogleg: 1, water: 'none' }),
    h('Comp Room', 3, 150, { water: 'pond', greenBunkers: 2 }),
    h('The Strip', 5, 520, { dogleg: -1, fairwayBunkers: 2, water: 'lake_left' }),
    h('Pit Boss', 4, 395, { fairway: 'narrow', greenBunkers: 2, slope: 'tricky', slopeDir: 2 }),
    h('Double Down', 4, 330, { dogleg: 2, trees: 'lined', treeKind: 'eucalyptus' }),
    h('Snake Eyes', 3, 205, { greenBunkers: 3, green: 'small' }),
    h('The Shoe', 4, 410, { water: 'creek', fairway: 'wide' }),
    h('High Limit', 5, 560, { dogleg: 1, fairwayBunkers: 3, water: 'lake_right', treeKind: 'pine' }),
    h('House Edge', 4, 385, { greenBunkers: 2, slope: 'tricky', slopeDir: 5, pin: { x: 0.6, y: 0.5 } }),
  ].map((x, i) => ({ ...x, name: x.name || `Hole ${i + 1}` })),
};

/** Centerline: straight, or bent at the corner by the dogleg (15° per step). */
export function centerlineOf(s: HoleSpec): Vec2[] {
  if (s.dogleg === 0 || s.par === 3) return [{ x: 0, y: 0 }, { x: 0, y: s.length }];
  const corner = s.par === 5 ? s.length * 0.52 : Math.min(s.length * 0.62, 260);
  const a = s.dogleg * 15 * DEG;
  const rest = s.length - corner;
  return [{ x: 0, y: 0 }, { x: 0, y: corner }, { x: Math.sin(a) * rest, y: corner + Math.cos(a) * rest }];
}

/** A stretch of the centerline between two distances from the tee. */
function slice(line: Vec2[], from: number, to: number, steps = 8): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i <= steps; i++) out.push(pointAlongPolyline(line, from + ((to - from) * i) / steps));
  return out;
}

/** Unit direction and left-hand normal at a distance along the line. */
function frame(line: Vec2[], along: number): { p: Vec2; d: Vec2; n: Vec2 } {
  const p = pointAlongPolyline(line, along);
  const q = pointAlongPolyline(line, Math.min(polylineLength(line), along + 2));
  const p0 = pointAlongPolyline(line, Math.max(0, along - 2));
  const d = norm(sub(q, p0));
  return { p, d, n: { x: -d.y, y: d.x } };
}

const ell = (c: Vec2, rx: number, ry: number, rot: number): Shape => ({ type: 'ellipse', x: c.x, y: c.y, rx, ry, rot });

export function buildHole(s: HoleSpec, number: number): HoleDef {
  const line = centerlineOf(s);
  const L = polylineLength(line);
  const end = frame(line, L);
  const rot = Math.atan2(end.d.x, end.d.y) * -1;
  const [rx, ry] = GREEN_R[s.green];
  const green: Ellipse = { x: end.p.x, y: end.p.y, rx, ry, rot };
  // Pin: inside 70% of the green, in the green's own frame (x across, y along the hole).
  const pinLocal = add(scale(end.n, -s.pin.x * rx * 0.7), scale(end.d, s.pin.y * ry * 0.7));
  const pin = add(end.p, pinLocal);
  const slopeA = s.slopeDir * 45 * DEG;
  const downhill = add(scale(end.d, -Math.cos(slopeA)), scale(end.n, -Math.sin(slopeA)));
  const greenSlope = scale(downhill, SLOPE_MAG[s.slope]);
  const hw = FAIRWAY_HW[s.fairway];
  const fairEnd = L - ry - 4;
  const fairways: Shape[] = s.par === 3 ? [{ type: 'strip', pts: slice(line, Math.max(10, L - ry - 24), fairEnd, 3), hw: rx * 0.8 }] : [{ type: 'strip', pts: slice(line, 40, fairEnd), hw }];

  // Greenside bunkers: front-right, left, back (placed off the green's edge).
  const greenBunkers: Shape[] = [];
  // (across, along) in green radii, and how far off the edge: the diagonal one sits further out so it never reaches a pin.
  const spots: [number, number, number][] = [[-0.8, -0.7, 9], [1, 0, 5], [0, 1, 5]];
  for (let i = 0; i < s.greenBunkers; i++) {
    const [ax, ay, gap] = spots[i];
    const c = add(end.p, add(scale(end.n, -ax * (rx + gap)), scale(end.d, ay * (ry + gap))));
    greenBunkers.push(ell(c, 6.5, 4, rot + (i === 1 ? Math.PI / 2 : 0)));
  }
  // Fairway bunkers: in the driving zone, alternating sides.
  const fairwayBunkers: Shape[] = [];
  for (let i = 0; i < s.fairwayBunkers; i++) {
    const along = Math.min(fairEnd - 30, 225 + i * 32);
    if (along < 120) break;
    const f = frame(line, along);
    const side = i % 2 === 0 ? 1 : -1;
    fairwayBunkers.push(ell(add(f.p, scale(f.n, side * (hw + 2))), 8, 5, Math.atan2(f.d.x, f.d.y) * -1));
  }

  const water: Shape[] = [];
  if (s.water === 'pond') {
    const f = frame(line, Math.max(20, L - ry - 22));
    water.push(ell(f.p, rx + 10, 8, Math.atan2(f.d.x, f.d.y) * -1));
  } else if (s.water === 'creek') {
    const f = frame(line, s.par === 3 ? L * 0.5 : Math.min(L * 0.58, L - ry - 45));
    water.push({ type: 'strip', pts: [add(f.p, scale(f.n, CORRIDOR + 20)), add(f.p, scale(f.n, -(CORRIDOR + 20)))], hw: 4 });
  } else if (s.water === 'lake_left' || s.water === 'lake_right') {
    const side = s.water === 'lake_left' ? 1 : -1;
    const a = L * 0.35;
    const b = L - ry - 12;
    const pts: Vec2[] = [];
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const f = frame(line, a + (b - a) * t);
      pts.push(add(f.p, scale(f.n, side * (hw + 4))));
    }
    for (const t of [1, 0.75, 0.5, 0.25, 0]) {
      const f = frame(line, a + (b - a) * t);
      pts.push(add(f.p, scale(f.n, side * (hw + 4 + 22 * Math.sin(Math.PI * (0.15 + t * 0.7)) + 6))));
    }
    water.push({ type: 'poly', pts });
  }

  // Trees: lines along the corridor, kept off the fairway, the green, the tee and the water.
  const seed = hashString(`resort-${number}-${s.name}-${s.par}-${s.length}`);
  const r = rng(seed);
  let trees: TreeDef[] =
    s.trees === 'none' ? [] : treeLines(line, hw + 18, { seed, spacing: s.trees === 'lined' ? 26 : 58, kinds: [s.treeKind], from: 30, to: L - 10 });
  const clearOf = (t: TreeDef) =>
    distToPolyline(t, line) > hw + 6 &&
    !inEllipse(t, green, 10) &&
    Math.hypot(t.x, t.y) > 18 &&
    distToPolyline(t, line) < CORRIDOR - 2 &&
    !water.some((w) => (w.type === 'ellipse' ? inEllipse(t, w, 4) : w.type === 'strip' ? distToPolyline(t, w.pts) < w.hw + 4 : false));
  trees = trees.filter(clearOf);
  // A signature tree behind the green when the hole is lined.
  if (s.trees === 'lined') trees.push(makeTree(end.p.x + end.d.x * (ry + 16), end.p.y + end.d.y * (ry + 16), s.treeKind, r.range(1.1, 1.3)));

  return {
    number,
    par: s.par,
    name: s.name,
    pin,
    centerline: line,
    corridorHalfWidth: CORRIDOR,
    fairways,
    green,
    greenSlope,
    bunkers: [...fairwayBunkers, ...greenBunkers],
    water,
    trees,
  };
}

export function buildCourse(spec: ResortCourseSpec, resortName: string): CourseDef {
  const s = cleanCourse(spec);
  return {
    id: RESORT_COURSE_ID,
    name: s.name,
    location: resortName,
    blurb: 'Your nine, behind your casino. You built every bunker.',
    difficulty: 0,
    theme: { backdrops: [s.backdrop] },
    holes: s.holes.map((x, i) => buildHole(x, i + 1)),
  };
}

export const coursePar = (s: ResortCourseSpec) => s.holes.reduce((a, x) => a + x.par, 0);
export const courseYards = (s: ResortCourseSpec) => s.holes.reduce((a, x) => a + x.length, 0);
