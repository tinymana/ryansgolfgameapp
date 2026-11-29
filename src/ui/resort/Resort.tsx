/**
 * The $1B easter egg: Ryan's own resort & casino, with nine holes out back.
 *
 * - ResortCard (casino tab): hidden until the bank has once reached $1,000,000,000. Before the
 *   deed is signed it opens the Deed scene (Baba's call, then name the place); after, it links
 *   to the Course Designer and to a round on your nine.
 * - ResortScreen (full screen, like the muni): 'design' or 'play'.
 *
 * Art: none yet (placeholder styling only); the owner is supplying resort art and dealers.
 */
import { useMemo, useState, type MouseEvent } from 'react';
import { DEFAULT_RESORT_NAME, RESORT_BANK, resortBest, resortCourse, resortName } from '../../career/engine';
import { simHole } from '../../career/field';
import { playerRating, shotModifiers } from '../../career/stats';
import { holeYardage, shapePolygon, type HoleDef } from '../../golf/course';
import { ellipsePolygon, rng, stripPolygon, type Vec2 } from '../../golf/math';
import { corridorLine } from '../../golf/course';
import {
  buildCourse, buildHole, cleanHole, coursePar, courseYards, GREEN_R, LENGTHS, MAX_HOLES,
  type HoleSpec, type ResortCourseSpec,
} from '../../resort/courseBuilder';
import { appearanceOf, resolveLook } from '../../story/appearance';
import { phaseOf, ryanSay } from '../../story/phase';
import type { HoleSetup } from '../../game/RoundScene';
import { Dialog } from '../components/Dialog';
import { useGame } from '../GameContext';
import { formatMoney, toPar } from '../format';
import { HolePlayer } from '../tournament/TournamentView';

export const RESORT_EVENT = 'wtg:resort';
export type ResortMode = 'design' | 'play';
export const openResortScreen = (mode: ResortMode) => window.dispatchEvent(new CustomEvent(RESORT_EVENT, { detail: mode }));

// ───────────────────────── The card and the deed ─────────────────────────

const DEED_SCENE: { who: 'narrator' | 'baba' | 'ryan'; text: string }[] = [
  { who: 'narrator', text: 'The bank app shows a one and nine zeros. Ryan counts them twice, then a third time, out loud, in a parking lot.' },
  { who: 'narrator', text: 'The phone rings. Baba.' },
  { who: 'baba', text: 'A billion? {Habibi}, I saw it on the news. Between the weather and a dog that skateboards. The dog got more time.' },
  { who: 'ryan', text: "Baba. I'm buying a casino." },
  { who: 'baba', text: "Good. Buy one with a golf course. Then fix the sprinkler on seven at the muni. It's been spitting on the ladies' tee since 1994." },
  { who: 'narrator', text: 'The realtor slides a deed across the table. It is printed on gold paper. The pen is gold. The realtor is wearing, it must be said, a lot of gold.' },
  { who: 'narrator', text: 'Behind the casino: nine holes of dirt and one confused goat. Baba says that is a course if you squint.' },
];

export function ResortCard() {
  const { state } = useGame();
  const c = state.career;
  const peak = Math.max(state.expansion.peakBalance, state.balance);
  const name = resortName(c);
  const [deed, setDeed] = useState(false);
  if (peak < RESORT_BANK && !name) return null;
  const spec = name ? resortCourse(c) : null;
  const best = resortBest(c);
  return (
    <section className="hub-card resort-card" data-testid="resort-card">
      <div className="resort-badge" aria-hidden>🏰</div>
      {name && spec ? (
        <div className="resort-body">
          <h2 className="hub-title">{name}</h2>
          <p className="muted">Yours. All of it. Out back: <b>{spec.name}</b>, {spec.holes.length} holes, par {coursePar(spec)}, {courseYards(spec).toLocaleString('en-US')} yards.{best ? ` Course record: ${best}.` : ''}</p>
          <div className="btn-row">
            <button className="btn primary" onClick={() => openResortScreen('play')} disabled={!!c.active} title={c.active ? 'Finish your tournament first' : undefined} data-testid="resort-play">Play your {spec.holes.length === 9 ? 'nine' : 'course'}</button>
            <button className="btn" onClick={() => openResortScreen('design')} data-testid="resort-design">Course Designer</button>
            <button className="btn ghost" onClick={() => setDeed(true)} data-testid="resort-rename">Rename</button>
          </div>
        </div>
      ) : (
        <div className="resort-body">
          <h2 className="hub-title">A casino is for sale</h2>
          <p>Your bank hit {formatMoney(RESORT_BANK)}. A realtor in a gold suit has been waiting by the valet stand all night.</p>
          <button className="btn primary" onClick={() => setDeed(true)} data-testid="resort-deed">Hear the realtor out</button>
        </div>
      )}
      {deed && <DeedDialog renaming={!!name} onClose={() => setDeed(false)} />}
    </section>
  );
}

function DeedDialog({ renaming, onClose }: { renaming: boolean; onClose: () => void }) {
  const { state, services, run, notify } = useGame();
  const phase = phaseOf(state.career);
  const [step, setStep] = useState(renaming ? DEED_SCENE.length : 0);
  const [name, setName] = useState(resortName(state.career) ?? DEFAULT_RESORT_NAME);
  const sign = async () => {
    const o = await run(() => services.career.openResort(name));
    if (o) {
      notify({ kind: 'trophy', title: o.message ?? 'Signed', body: renaming ? undefined : 'The Course Designer is open. Go build your nine.' });
      onClose();
    }
  };
  const lines = DEED_SCENE.slice(0, step + 1);
  return (
    <Dialog title={renaming ? 'Rename your resort' : 'The deed'} onClose={onClose} wide>
      {!renaming && (
        <div className="deed-scene" data-testid="deed-scene">
          {lines.map((l, i) => (
            <p key={i} className={`deed-line ${l.who}`}>
              {l.who === 'baba' && <b>Baba: </b>}
              {l.who === 'ryan' && <b>Ryan: </b>}
              {ryanSay(phase, l.text)}
            </p>
          ))}
        </div>
      )}
      {step < DEED_SCENE.length - 1 ? (
        <div className="btn-row">
          <button className="btn primary" autoFocus onClick={() => setStep((s) => s + 1)} data-testid="deed-next">Next</button>
        </div>
      ) : (
        <form
          className="deed-sign"
          onSubmit={(e) => {
            e.preventDefault();
            void sign();
          }}
        >
          <label>
            Name your casino
            <input value={name} maxLength={32} onChange={(e) => setName(e.target.value)} autoFocus data-testid="deed-name" />
          </label>
          <div className="btn-row">
            <button type="button" className="btn ghost" onClick={onClose}>Not yet</button>
            <button type="submit" className="btn primary" data-testid="deed-sign">{renaming ? 'Rename' : 'Sign the deed (gold pen)'}</button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

// ───────────────────────── The full screen ─────────────────────────

export function ResortScreen({ mode, onExit }: { mode: ResortMode; onExit: () => void }) {
  return mode === 'design' ? <CourseDesigner onExit={onExit} /> : <ResortRound onExit={onExit} />;
}

// ───────────────────────── Course Designer ─────────────────────────

const PAR_LABEL = { 3: 'Par 3', 4: 'Par 4', 5: 'Par 5' } as const;
const DOGLEG = ['Hard left', 'Left', 'Straight', 'Right', 'Hard right'];
const SLOPE_DIRS = ['toward the tee', 'front-left', 'left', 'back-left', 'away', 'back-right', 'right', 'front-right'];

function Choice<T extends string | number>({ label, value, options, onChange, testId }: { label: string; value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; testId?: string }) {
  return (
    <div className="cd-field" role="group" aria-label={label} data-testid={testId}>
      <span className="cd-label">{label}</span>
      <div className="cd-choices">
        {options.map((o) => (
          <button key={String(o.v)} type="button" className={value === o.v ? 'on' : ''} aria-pressed={value === o.v} onClick={() => onChange(o.v)}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}

function CourseDesigner({ onExit }: { onExit: () => void }) {
  const { state, services, run, notify } = useGame();
  const saved = resortCourse(state.career);
  const [course, setCourse] = useState<ResortCourseSpec>(saved);
  const [sel, setSel] = useState(0);
  const dirty = JSON.stringify(course) !== JSON.stringify(saved);
  const [warnLeave, setWarnLeave] = useState(false);
  const spec = course.holes[sel];
  const hole = useMemo(() => buildHole(spec, sel + 1), [spec, sel]);

  const setHole = (patch: Partial<HoleSpec>) => {
    const next = cleanHole({ ...spec, ...patch }, sel);
    setCourse({ ...course, holes: course.holes.map((h, i) => (i === sel ? next : h)) });
  };
  const setPar = (par: 3 | 4 | 5) => {
    const [lo, hi] = LENGTHS[par];
    setHole({ par, length: Math.min(hi, Math.max(lo, spec.length)) });
  };
  const addHole = () => {
    if (course.holes.length >= MAX_HOLES) return;
    setCourse({ ...course, holes: [...course.holes, cleanHole({ name: `Hole ${course.holes.length + 1}`, par: 4, length: 380 }, course.holes.length)] });
    setSel(course.holes.length);
  };
  const removeHole = () => {
    if (course.holes.length <= 1) return;
    setCourse({ ...course, holes: course.holes.filter((_, i) => i !== sel) });
    setSel(Math.max(0, sel - 1));
  };
  const save = async () => {
    const o = await run(() => services.career.saveResortCourse(course));
    if (o) notify({ kind: 'info', title: o.message ?? 'Saved' });
  };
  const leave = () => {
    if (dirty && !warnLeave) return setWarnLeave(true);
    onExit();
  };

  return (
    <div className="round course-designer" data-testid="course-designer">
      <div className="round-bar">
        <span className="pill">Designer</span>
        <strong>{resortName(state.career)}</strong>
        <span className="muted">{course.holes.length} holes · par {coursePar(course)} · {courseYards(course).toLocaleString('en-US')} yds</span>
      </div>
      <div className="cd-layout">
        <section className="hub-card cd-holes">
          <label className="cd-course-name">
            Course name
            <input value={course.name} maxLength={32} onChange={(e) => setCourse({ ...course, name: e.target.value })} onBlur={() => setCourse({ ...course, name: course.name.trim() || 'The Back Nine' })} data-testid="cd-course-name" />
          </label>
          <ol className="cd-hole-list">
            {course.holes.map((h, i) => (
              <li key={i}>
                <button className={i === sel ? 'on' : ''} onClick={() => setSel(i)} data-testid={`cd-hole-${i + 1}`}>
                  <b>{i + 1}</b> {h.name} <small>Par {h.par} · {h.length}y</small>
                </button>
              </li>
            ))}
          </ol>
          <div className="btn-row">
            <button className="btn small" onClick={addHole} disabled={course.holes.length >= MAX_HOLES} data-testid="cd-add">+ Hole</button>
            <button className="btn small ghost" onClick={removeHole} disabled={course.holes.length <= 1} data-testid="cd-remove">Remove hole {sel + 1}</button>
          </div>
          <Choice label="Backdrop" value={course.backdrop} options={[{ v: 'mountains', label: 'Mountains' }, { v: 'coast', label: 'Coast' }, { v: 'city', label: 'City' }]} onChange={(v) => setCourse({ ...course, backdrop: v })} />
        </section>

        <section className="hub-card cd-preview">
          <h2 className="hub-title">Hole {sel + 1} · {spec.name}</h2>
          <p className="muted">Par {spec.par} · {holeYardage(hole)} yards to the pin. Click the green to move the pin.</p>
          <HoleMap hole={hole} spec={spec} onPin={(pin) => setHole({ pin })} />
        </section>

        <section className="hub-card cd-controls" data-testid="cd-controls">
          <label className="cd-field">
            <span className="cd-label">Hole name</span>
            <input value={spec.name} maxLength={28} onChange={(e) => setCourse({ ...course, holes: course.holes.map((h, i) => (i === sel ? { ...h, name: e.target.value } : h)) })} onBlur={() => setHole({ name: spec.name })} data-testid="cd-name" />
          </label>
          <Choice label="Par" value={spec.par} options={[3, 4, 5].map((p) => ({ v: p as 3 | 4 | 5, label: PAR_LABEL[p as 3 | 4 | 5] }))} onChange={setPar} testId="cd-par" />
          <label className="cd-field">
            <span className="cd-label">Length <b>{spec.length} yds</b></span>
            <input type="range" min={LENGTHS[spec.par][0]} max={LENGTHS[spec.par][1]} step={5} value={spec.length} onChange={(e) => setHole({ length: Number(e.target.value) })} data-testid="cd-length" />
          </label>
          {spec.par !== 3 && <Choice label="Dogleg" value={spec.dogleg} options={[-2, -1, 0, 1, 2].map((d) => ({ v: d, label: DOGLEG[d + 2] }))} onChange={(v) => setHole({ dogleg: v })} testId="cd-dogleg" />}
          {spec.par !== 3 && <Choice label="Fairway" value={spec.fairway} options={[{ v: 'narrow', label: 'Narrow' }, { v: 'normal', label: 'Normal' }, { v: 'wide', label: 'Wide' }]} onChange={(v) => setHole({ fairway: v })} />}
          <Choice label="Green" value={spec.green} options={(Object.keys(GREEN_R) as (keyof typeof GREEN_R)[]).map((g) => ({ v: g, label: g[0].toUpperCase() + g.slice(1) }))} onChange={(v) => setHole({ green: v })} />
          <Choice label="Green slope" value={spec.slope} options={[{ v: 'flat', label: 'Flat' }, { v: 'gentle', label: 'Gentle' }, { v: 'tricky', label: 'Tricky' }]} onChange={(v) => setHole({ slope: v })} />
          {spec.slope !== 'flat' && (
            <label className="cd-field">
              <span className="cd-label">Breaks <b>{SLOPE_DIRS[spec.slopeDir]}</b></span>
              <input type="range" min={0} max={7} step={1} value={spec.slopeDir} onChange={(e) => setHole({ slopeDir: Number(e.target.value) })} />
            </label>
          )}
          {spec.par !== 3 && <Choice label="Fairway bunkers" value={spec.fairwayBunkers} options={[0, 1, 2, 3].map((n) => ({ v: n, label: String(n) }))} onChange={(v) => setHole({ fairwayBunkers: v })} />}
          <Choice label="Greenside bunkers" value={spec.greenBunkers} options={[0, 1, 2, 3].map((n) => ({ v: n, label: String(n) }))} onChange={(v) => setHole({ greenBunkers: v })} testId="cd-gbunkers" />
          <Choice label="Water" value={spec.water} options={[{ v: 'none', label: 'None' }, { v: 'pond', label: 'Pond' }, { v: 'creek', label: 'Creek' }, { v: 'lake_left', label: 'Lake left' }, { v: 'lake_right', label: 'Lake right' }]} onChange={(v) => setHole({ water: v })} testId="cd-water" />
          <Choice label="Trees" value={spec.trees} options={[{ v: 'none', label: 'None' }, { v: 'sparse', label: 'Sparse' }, { v: 'lined', label: 'Lined' }]} onChange={(v) => setHole({ trees: v })} />
          {spec.trees !== 'none' && <Choice label="Tree kind" value={spec.treeKind} options={[{ v: 'palm', label: 'Palms' }, { v: 'eucalyptus', label: 'Eucalyptus' }, { v: 'pine', label: 'Pines' }]} onChange={(v) => setHole({ treeKind: v })} />}
        </section>
      </div>
      {warnLeave && dirty && <p className="warn-text cd-warn" data-testid="cd-unsaved">You have unsaved changes. Press Back again to leave without saving.</p>}
      <div className="btn-row cd-actions">
        <button className="btn ghost" onClick={leave} data-testid="cd-exit">{warnLeave && dirty ? 'Leave without saving' : 'Back'}</button>
        <button className="btn ghost" onClick={() => setCourse(saved)} disabled={!dirty}>Undo changes</button>
        <button className="btn primary" onClick={save} disabled={!dirty} data-testid="cd-save">{dirty ? 'Save course' : 'Saved'}</button>
      </div>
    </div>
  );
}

/** Top-down map of a hole (tee at the bottom). Click the green to place the pin. */
function HoleMap({ hole, spec, onPin }: { hole: HoleDef; spec: HoleSpec; onPin: (pin: { x: number; y: number }) => void }) {
  const corridor = stripPolygon(corridorLine(hole), hole.corridorHalfWidth);
  const xs = corridor.map((p) => p.x);
  const ys = corridor.map((p) => p.y);
  const minX = Math.min(...xs) - 4;
  const maxX = Math.max(...xs) + 4;
  const minY = Math.min(...ys) - 4;
  const maxY = Math.max(...ys) + 4;
  // Flip y so the tee is at the bottom of the picture.
  const P = (p: Vec2) => `${(p.x - minX).toFixed(1)},${(maxY - p.y).toFixed(1)}`;
  const path = (pts: Vec2[]) => pts.map(P).join(' ');
  const g = hole.green;
  const onClick = (e: MouseEvent<SVGSVGElement>) => {
    const svg = e.currentTarget;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const m = svg.getScreenCTM();
    if (!m) return;
    const loc = pt.matrixTransform(m.inverse());
    const world = { x: loc.x + minX, y: maxY - loc.y };
    // Into the green's frame: x across (golfer's right), y along the hole.
    const rot = g.rot ?? 0;
    const dx = world.x - g.x;
    const dy = world.y - g.y;
    const lx = dx * Math.cos(-rot) - dy * Math.sin(-rot);
    const ly = dx * Math.sin(-rot) + dy * Math.cos(-rot);
    const [rx, ry] = GREEN_R[spec.green];
    const px = lx / (rx * 0.7);
    const py = ly / (ry * 0.7);
    if (Math.hypot(lx / rx, ly / ry) > 1.25) return; // not on (or right next to) the green
    onPin({ x: Math.max(-1, Math.min(1, px)), y: Math.max(-1, Math.min(1, py)) });
  };
  return (
    <svg className="hole-map" viewBox={`0 0 ${(maxX - minX).toFixed(1)} ${(maxY - minY).toFixed(1)}`} role="img" aria-label={`Map of ${hole.name}`} onClick={onClick} data-testid="cd-map">
      <polygon points={path(corridor)} className="hm-rough" />
      {hole.fairways.map((s, i) => <polygon key={`f${i}`} points={path(shapePolygon(s))} className="hm-fairway" />)}
      {hole.water.map((s, i) => <polygon key={`w${i}`} points={path(shapePolygon(s))} className="hm-water" />)}
      <polygon points={path(ellipsePolygon(g, 2.2))} className="hm-fringe" />
      <polygon points={path(ellipsePolygon(g))} className="hm-green" />
      {hole.bunkers.map((s, i) => <polygon key={`b${i}`} points={path(shapePolygon(s))} className="hm-bunker" />)}
      {hole.trees.map((t, i) => <circle key={`t${i}`} cx={t.x - minX} cy={maxY - t.y} r={t.r} className={`hm-tree ${t.kind}`} />)}
      <rect x={-5 - minX} y={maxY - 5} width={10} height={10} className="hm-tee" />
      <polyline points={path(hole.centerline)} className="hm-line" />
      <line x1={hole.pin.x - minX} y1={maxY - hole.pin.y} x2={hole.pin.x - minX} y2={maxY - hole.pin.y - 9} className="hm-pole" />
      <polygon points={`${hole.pin.x - minX},${maxY - hole.pin.y - 9} ${hole.pin.x - minX + 6},${maxY - hole.pin.y - 7} ${hole.pin.x - minX},${maxY - hole.pin.y - 5}`} className="hm-flag" />
      <circle cx={hole.pin.x - minX} cy={maxY - hole.pin.y} r={1.2} className="hm-cup" />
    </svg>
  );
}

// ───────────────────────── Playing your nine ─────────────────────────

function ResortRound({ onExit }: { onExit: () => void }) {
  const { state, services, run, notify } = useGame();
  const c = state.career;
  const name = resortName(c) ?? DEFAULT_RESORT_NAME;
  const course = useMemo(() => buildCourse(resortCourse(c), name), [c.flags.resortCourse, name]); // eslint-disable-line react-hooks/exhaustive-deps
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 30));
  const [holes, setHoles] = useState<number[]>([]);
  const [started, setStarted] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const count = course.holes.length;
  const idx = holes.length;
  const done = started && idx >= count;
  const pars = course.holes.map((h) => h.par);
  const total = holes.reduce((a, b) => a + b, 0);
  const parSoFar = pars.slice(0, idx).reduce((a, b) => a + b, 0);

  const setup: HoleSetup | null = useMemo(() => {
    if (!started || done) return null;
    const r = rng(seed + idx * 7919);
    const mods = shotModifiers(c, 0);
    return {
      hole: course.holes[idx],
      holeIndex: idx,
      holeCount: count,
      theme: course.theme,
      courseId: course.id,
      wind: { mph: Math.round(r.next() * 12), heading: Math.round(r.next() * 360) },
      golferName: 'Ryan',
      look: resolveLook(appearanceOf(c)).sheet,
      statusLine: `${course.name.toUpperCase()} · Hole ${idx + 1}/${count} · ${toPar(total - parSoFar)}`,
      strength: mods.strength,
      mods,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, idx]);

  const finish = async (card: number[]) => {
    const o = await run(() => services.career.recordResortRound(card));
    if (o?.message) {
      setSaved(o.message);
      notify({ kind: 'info', title: o.message });
    }
  };
  const holeDone = (strokes: number) => {
    const card = [...holes, strokes];
    setHoles(card);
    if (card.length >= count) void finish(card);
  };
  const simRest = () => {
    const r = rng(seed ^ 0x5eed);
    const rating = playerRating(c);
    const card = [...holes];
    while (card.length < count) card.push(simHole(pars[card.length], rating, r));
    setHoles(card);
    void finish(card);
  };

  return (
    <div className="round resort-round" data-testid="resort-round">
      <div className="round-bar">
        <span className="pill">Resort</span>
        <strong>{course.name}</strong>
        <span className="muted">{name} · casual round · not in the career record</span>
        <span className="round-skins"><span className="me">Ryan {started ? toPar(total - parSoFar) : 'E'}</span></span>
      </div>
      {!started ? (
        <section className="hub-card between">
          <h2 className="hub-title">{course.name}</h2>
          <p>The goat has been relocated to a suite. A valet holds your bag. The first tee has a chandelier on it, because you asked, and nobody said no.</p>
          <p className="muted">{count} holes · par {pars.reduce((a, b) => a + b, 0)}{resortBest(c) ? ` · course record ${resortBest(c)}` : ''}</p>
          <div className="btn-row">
            <button className="btn primary" onClick={() => setStarted(true)} data-testid="resort-tee-off">Tee off</button>
            <button className="btn ghost" onClick={onExit}>Back</button>
          </div>
        </section>
      ) : !done && setup ? (
        <HolePlayer setup={setup} onComplete={holeDone} onSimRest={simRest} />
      ) : (
        <section className="hub-card between" data-testid="resort-done">
          <h2 className="hub-title">Card signed: {total} ({toPar(total - pars.reduce((a, b) => a + b, 0))})</h2>
          <p className="muni-card">{holes.map((h, i) => <span key={i} className={h < pars[i] ? 'under' : h > pars[i] ? 'over' : ''}>{h}</span>)}</p>
          {saved && <p>{saved}</p>}
          <p className="muted">Baba calls. He heard you built a course. He asks if the sprinkler on seven is fixed yet. It is not.</p>
          <div className="btn-row">
            <button className="btn primary" onClick={onExit} data-testid="resort-exit">Back to the casino</button>
            <button className="btn ghost" onClick={() => openResortScreen('design')}>Edit the course</button>
          </div>
        </section>
      )}
    </div>
  );
}
