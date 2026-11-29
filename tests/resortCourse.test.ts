import { describe, expect, it } from 'vitest';
import { surfaceAt } from '../src/golf/course';
import { inEllipse, rng } from '../src/golf/math';
import { buildCourse, buildHole, cleanCourse, cleanHole, DEFAULT_COURSE, LENGTHS, type HoleSpec } from '../src/resort/courseBuilder';

const randomSpec = (seed: number): HoleSpec => {
  const r = rng(seed);
  const par = ([3, 4, 5] as const)[r.int(0, 2)];
  const [lo, hi] = LENGTHS[par];
  const of = <T,>(xs: readonly T[]) => xs[r.int(0, xs.length - 1)];
  return cleanHole({
    name: `R${seed}`, par, length: r.range(lo, hi), dogleg: r.int(-2, 2),
    fairway: of(['narrow', 'normal', 'wide'] as const), green: of(['small', 'medium', 'large'] as const),
    slope: of(['flat', 'gentle', 'tricky'] as const), slopeDir: r.int(0, 7),
    fairwayBunkers: r.int(0, 3), greenBunkers: r.int(0, 3),
    water: of(['none', 'pond', 'creek', 'lake_left', 'lake_right'] as const),
    trees: of(['none', 'sparse', 'lined'] as const), treeKind: of(['palm', 'eucalyptus', 'pine'] as const),
    pin: { x: r.range(-1, 1), y: r.range(-1, 1) },
  }, 0);
};

describe('Course Designer: every built hole is playable', () => {
  it('500 random holes: clear tee, pin on the green and dry, green in bounds, sensible yardage', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const s = randomSpec(seed);
      const h = buildHole(s, 1);
      expect(surfaceAt(h, { x: 0, y: 0 }), `tee ${seed}`).toBe('tee');
      expect(surfaceAt(h, h.pin), `pin ${seed} ${JSON.stringify(s)}`).toBe('green');
      expect(inEllipse(h.pin, h.green)).toBe(true);
      expect(surfaceAt(h, { x: h.green.x, y: h.green.y }), `green centre ${seed}`).toBe('green');
      // The straight line off the tee is playable for the first 20 yards (no water or OB).
      for (let y = 6; y <= 20; y += 2) expect(['tee', 'fairway', 'rough'], `start ${seed}`).toContain(surfaceAt(h, { x: 0, y }));
      for (const t of h.trees) expect(Math.hypot(t.x - h.pin.x, t.y - h.pin.y)).toBeGreaterThan(8);
    }
  });

  it('cleans bad saves into valid specs', () => {
    const c = cleanCourse({ name: '', holes: [{ par: 7, length: -5, water: 'lava', pin: { x: 9 } }] });
    expect(c.holes).toHaveLength(1);
    expect(c.holes[0].par).toBe(4);
    expect(c.holes[0].length).toBe(LENGTHS[4][0]);
    expect(c.holes[0].water).toBe('none');
    expect(c.holes[0].pin.x).toBe(1);
    expect(cleanCourse(null).holes).toHaveLength(9);
    expect(cleanCourse({ holes: Array(12).fill({}) }).holes).toHaveLength(9);
  });

  it('the starter course is a par 36 nine and builds deterministically', () => {
    expect(DEFAULT_COURSE.holes.reduce((a, x) => a + x.par, 0)).toBe(36);
    const a = buildCourse(DEFAULT_COURSE, 'Test');
    expect(a.holes).toHaveLength(9);
    expect(JSON.stringify(buildCourse(DEFAULT_COURSE, 'Test'))).toBe(JSON.stringify(a));
  });
});

describe('The resort ($1B easter egg)', () => {
  it('needs a billion-dollar peak; signs once, names, renames, saves a course, keeps per-layout bests', async () => {
    const E = await import('../src/career/engine');
    const c0 = E.newCareerState(3);
    expect(() => E.openResort(c0, 999_999_999, 'Nope')).toThrow(/billion/);
    const o = E.openResort(c0, 1_000_000_000, '  The   Goat  ');
    expect(E.resortName(o.career)).toBe('The Goat');
    expect(E.resortCourse(o.career).holes).toHaveLength(9);
    expect(E.withAchievements(o).unlocked).toContain('the_house');
    expect(E.resortName(E.openResort(o.career, 1e9, '').career)).toBe(E.DEFAULT_RESORT_NAME);
    expect(() => E.saveResortCourse(c0, {})).toThrow(/own the resort/);
    const saved = E.saveResortCourse(o.career, { name: 'Short Nine', holes: [{ par: 3, length: 120 }, { par: 3, length: 140 }] }).career;
    expect(E.resortCourse(saved).holes).toHaveLength(2);
    const r1 = E.recordResortRound(saved, [3, 4]).career;
    expect(E.resortBest(r1)).toBe(7);
    expect(E.resortBest(E.recordResortRound(r1, [5, 5]).career)).toBe(7);
    // A new layout starts a fresh record.
    expect(E.resortBest(E.saveResortCourse(r1, DEFAULT_COURSE).career)).toBeNull();
    expect(() => E.recordResortRound(saved, [3, 4, 0])).toThrow(/scorecard/);
  });

  it('service: the deed checks the ledger peak, not the current bank', async () => {
    const { newCareer, RYAN } = await import('./helpers');
    const { s } = await newCareer();
    expect(await s.career.openResort('Too Soon').catch((e) => e.message)).toMatch(/billion/);
    await s.economy.post({ ownerId: RYAN, amount: 1_000_000_000, type: 'job_wage', sourceId: 't', idempotencyKey: 'bn' });
    await s.economy.post({ ownerId: RYAN, amount: -999_000_000, type: 'casino', sourceId: 't2', idempotencyKey: 'bn-loss' });
    const o = await s.career.openResort('Still Mine');
    expect(o.message).toMatch(/Still Mine/);
  });
});
