import { canvasFont, recordScore, theme, type CarnivalGame } from '../../carnival';

const { width: WIDTH, height: HEIGHT } = theme.canvas;

type ThemeColor = keyof typeof theme.colors;
type Random = () => number;

export const ROUND_TIME = 30;
export const HOLE_COUNT = 5;
export const HOLE_Y = 330;
export const CLOWN_RADIUS = 40;
/** A hit within this many seconds of the clown popping up is a fast hit. */
export const FAST_HIT_TIME = 0.4;
export const FAST_HIT_POINTS = 3;
export const HIT_POINTS = 1;
/** Hits less than this many seconds apart build a combo. */
export const COMBO_WINDOW = 0.8;
/** The combo count that sets off confetti and a bigger splat. */
export const COMBO_SIZE = 3;
export const FLASH_TIME = 0.15;
export const SHAKE_TIME = 0.25;
export const SWING_TIME = 0.18;
export const MAX_PARTICLES = 160;
export const MAX_SPLATS = 12;
export const SPLAT_LIFE = 2.5;
const GRAVITY = 600;

const PAINT: readonly ThemeColor[] = ['stripeA', 'water', 'danger', 'accent'];
const CONFETTI: readonly ThemeColor[] = ['stripeA', 'stripeB', 'accent', 'water', 'muted'];

export interface Clown {
  /** Seconds since it popped up. */
  age: number;
  /** Seconds it stays up before it ducks. */
  upFor: number;
  /** Seconds since it was hit, or null while it hasn't been. */
  hitAge: number | null;
}

export interface Hole {
  x: number;
  y: number;
  clown: Clown | null;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: ThemeColor;
  kind: 'blob' | 'confetti' | 'dust';
}

/** A paint or custard stain left on the booth, which drips and fades. */
export interface Splat {
  x: number;
  y: number;
  radius: number;
  color: ThemeColor;
  age: number;
}

export interface Bat {
  x: number;
  y: number;
  age: number;
}

export interface WhackAClownState {
  holes: Hole[];
  particles: Particle[];
  splats: Splat[];
  bat: Bat | null;
  score: number;
  /** Seconds since the round started. */
  time: number;
  /** Seconds until the next clown pops up. */
  nextPop: number;
  combo: number;
  /** The round time of the last hit, or null before the first. */
  lastHitAt: number | null;
  /** Seconds of screen shake left. */
  shake: number;
  phase: 'playing' | 'over';
}

export function createState(): WhackAClownState {
  const spacing = WIDTH / HOLE_COUNT;
  const holes = Array.from({ length: HOLE_COUNT }, (_, i) => ({
    x: spacing * i + spacing / 2,
    y: HOLE_Y,
    clown: null,
  }));
  return {
    holes,
    particles: [],
    splats: [],
    bat: null,
    score: 0,
    time: 0,
    nextPop: 0.5,
    combo: 0,
    lastHitAt: null,
    shake: 0,
    phase: 'playing',
  };
}

/** How far through the round we are, from 0 at the start to 1 at the end. */
function progress(time: number): number {
  return Math.min(Math.max(time / ROUND_TIME, 0), 1);
}

/** Seconds between clowns: 0.9 at the start of the round, down to 0.35 at the end. */
export function popInterval(time: number): number {
  return 0.9 - 0.55 * progress(time);
}

/** Seconds a clown stays up: 1.3 at the start of the round, down to 0.7 at the end. */
export function upTimeAt(time: number): number {
  return 1.3 - 0.6 * progress(time);
}

/** A fast hit, just after the clown pops up, scores more. */
export function scoreForHit(clown: Clown): number {
  return clown.age <= FAST_HIT_TIME ? FAST_HIT_POINTS : HIT_POINTS;
}

/** Adds particles, dropping the oldest so there are never more than MAX_PARTICLES. */
export function addParticles(state: WhackAClownState, particles: Particle[]): void {
  state.particles.push(...particles);
  if (state.particles.length > MAX_PARTICLES) {
    state.particles.splice(0, state.particles.length - MAX_PARTICLES);
  }
}

/** Adds a stain, dropping the oldest so there are never more than MAX_SPLATS. */
export function addSplat(state: WhackAClownState, splat: Splat): void {
  state.splats.push(splat);
  if (state.splats.length > MAX_SPLATS) {
    state.splats.splice(0, state.splats.length - MAX_SPLATS);
  }
}

/** Paint and custard blobs flying out from a hit, and the stain they leave. */
export function splatBurst(
  state: WhackAClownState,
  x: number,
  y: number,
  big: boolean,
  random: Random = Math.random,
): void {
  const count = big ? 24 : 12;
  const speed = big ? 420 : 280;
  addParticles(
    state,
    Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2 + random() * 0.4;
      const v = speed * (0.5 + random() * 0.5);
      return {
        x,
        y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 120,
        age: 0,
        life: 0.6 + random() * 0.3,
        size: (big ? 9 : 6) + random() * 5,
        color: PAINT[Math.floor(random() * PAINT.length)],
        kind: 'blob' as const,
      };
    }),
  );
  addSplat(state, {
    x,
    y: y - 20,
    radius: big ? 60 : 36,
    color: PAINT[Math.floor(random() * PAINT.length)],
    age: 0,
  });
}

/** A burst of confetti for a combo. */
export function confettiBurst(
  state: WhackAClownState,
  x: number,
  y: number,
  random: Random = Math.random,
): void {
  addParticles(
    state,
    Array.from({ length: 30 }, () => ({
      x,
      y,
      vx: (random() - 0.5) * 500,
      vy: -250 - random() * 300,
      age: 0,
      life: 1.2 + random() * 0.4,
      size: 4 + random() * 4,
      color: CONFETTI[Math.floor(random() * CONFETTI.length)],
      kind: 'confetti' as const,
    })),
  );
}

/** A small puff of dust where a swing missed. */
export function dustPuff(
  state: WhackAClownState,
  x: number,
  y: number,
  random: Random = Math.random,
): void {
  addParticles(
    state,
    Array.from({ length: 6 }, () => ({
      x,
      y,
      vx: (random() - 0.5) * 120,
      vy: -30 - random() * 50,
      age: 0,
      life: 0.4 + random() * 0.2,
      size: 6 + random() * 6,
      color: 'muted' as const,
      kind: 'dust' as const,
    })),
  );
}

/** Moves the particles and drops the ones that have faded out. */
export function stepParticles(state: WhackAClownState, dt: number): void {
  for (const p of state.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // Dust drifts and slows; blobs and confetti fall.
    if (p.kind === 'dust') {
      p.vx *= 1 - Math.min(dt * 3, 1);
      p.vy *= 1 - Math.min(dt * 3, 1);
    } else {
      p.vy += (p.kind === 'confetti' ? GRAVITY / 3 : GRAVITY) * dt;
    }
  }
  state.particles = state.particles.filter((p) => p.age < p.life);
}

/** Ages the stains and drops the ones that have faded out. */
export function stepSplats(state: WhackAClownState, dt: number): void {
  for (const splat of state.splats) splat.age += dt;
  state.splats = state.splats.filter((s) => s.age < SPLAT_LIFE);
}

/** How far a clown has risen out of its hole, from 0 to 1. */
export function riseOf(clown: Clown): number {
  const up = Math.min(clown.age / 0.12, 1);
  const down = Math.min((clown.upFor - clown.age) / 0.12, 1);
  return clown.hitAge !== null ? up : Math.max(Math.min(up, down), 0);
}

/** Where the centre of a clown's face is right now, as it rises and ducks. */
export function faceY(hole: Hole, clown: Clown): number {
  return hole.y - CLOWN_RADIUS * riseOf(clown);
}

/**
 * The clown under the point, if one is up and not already hit. Only the part of
 * the face above the hole's rim can be hit, since that's all that shows.
 */
export function clownAt(state: WhackAClownState, x: number, y: number): Hole | undefined {
  return state.holes.find(
    (hole) =>
      hole.clown !== null &&
      hole.clown.hitAge === null &&
      y <= hole.y &&
      Math.hypot(x - hole.x, y - faceY(hole, hole.clown)) <= CLOWN_RADIUS,
  );
}

/** Swings the bat at a point. Returns what happened, or null if the round is over. */
export function swing(
  state: WhackAClownState,
  x: number,
  y: number,
  random: Random = Math.random,
): 'hit' | 'miss' | null {
  if (state.phase !== 'playing') return null;
  state.bat = { x, y, age: 0 };

  const hole = clownAt(state, x, y);
  if (!hole || !hole.clown) {
    dustPuff(state, x, y, random);
    // A miss breaks the run of hits, so the next hit starts a new combo.
    state.combo = 0;
    state.lastHitAt = null;
    return 'miss';
  }

  const clown = hole.clown;
  state.score += scoreForHit(clown);
  clown.hitAge = 0;
  state.shake = SHAKE_TIME;
  const quick = state.lastHitAt !== null && state.time - state.lastHitAt <= COMBO_WINDOW;
  state.combo = quick ? state.combo + 1 : 1;
  state.lastHitAt = state.time;

  const combo = state.combo >= COMBO_SIZE;
  splatBurst(state, hole.x, hole.y - CLOWN_RADIUS, combo, random);
  if (combo) confettiBurst(state, hole.x, hole.y - CLOWN_RADIUS, random);
  return 'hit';
}

/** Advances the game by `dt` seconds. */
export function step(state: WhackAClownState, dt: number, random: Random = Math.random): void {
  stepParticles(state, dt);
  stepSplats(state, dt);
  state.shake = Math.max(state.shake - dt, 0);
  if (state.bat) {
    state.bat.age += dt;
    if (state.bat.age >= SWING_TIME) state.bat = null;
  }
  if (state.phase !== 'playing') return;

  state.time += dt;
  if (state.time >= ROUND_TIME) {
    state.time = ROUND_TIME;
    state.phase = 'over';
    for (const hole of state.holes) hole.clown = null;
    return;
  }

  for (const hole of state.holes) {
    const clown = hole.clown;
    if (!clown) continue;
    clown.age += dt;
    if (clown.hitAge !== null) clown.hitAge += dt;
    const done = clown.hitAge !== null ? clown.hitAge >= FLASH_TIME : clown.age >= clown.upFor;
    if (done) hole.clown = null;
  }

  state.nextPop -= dt;
  if (state.nextPop <= 0) {
    const empty = state.holes.filter((hole) => hole.clown === null);
    if (empty.length > 0) {
      const hole = empty[Math.floor(random() * empty.length)];
      hole.clown = { age: 0, upFor: upTimeAt(state.time), hitAge: null };
    }
    state.nextPop = popInterval(state.time);
  }
}

function drawClown(ctx: CanvasRenderingContext2D, hole: Hole, clown: Clown) {
  const { colors } = theme;
  const cx = hole.x;
  const cy = faceY(hole, clown);
  const flash = clown.hitAge !== null;

  // Only the part above the hole's rim shows.
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - CLOWN_RADIUS * 2, 0, CLOWN_RADIUS * 4, hole.y);
  ctx.clip();

  // Hair tufts.
  ctx.fillStyle = flash ? colors.text : colors.water;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * CLOWN_RADIUS * 0.85, cy - 6, CLOWN_RADIUS * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  // Face.
  ctx.fillStyle = flash ? colors.accent : colors.stripeB;
  ctx.beginPath();
  ctx.arc(cx, cy, CLOWN_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  // Hat.
  ctx.fillStyle = colors.stripeA;
  ctx.beginPath();
  ctx.moveTo(cx - 22, cy - CLOWN_RADIUS + 8);
  ctx.lineTo(cx + 22, cy - CLOWN_RADIUS + 8);
  ctx.lineTo(cx, cy - CLOWN_RADIUS - 34);
  ctx.closePath();
  ctx.fill();
  // Eyes: crosses once bopped.
  ctx.strokeStyle = colors.background;
  ctx.fillStyle = colors.background;
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    const ex = cx + side * 13;
    const ey = cy - 10;
    if (flash) {
      ctx.beginPath();
      ctx.moveTo(ex - 5, ey - 5);
      ctx.lineTo(ex + 5, ey + 5);
      ctx.moveTo(ex + 5, ey - 5);
      ctx.lineTo(ex - 5, ey + 5);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(ex, ey, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Nose and grin.
  ctx.fillStyle = colors.danger;
  ctx.beginPath();
  ctx.arc(cx, cy + 2, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = colors.stripeA;
  ctx.beginPath();
  ctx.arc(cx, cy + 10, 16, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

function drawBat(ctx: CanvasRenderingContext2D, bat: Bat) {
  const { colors } = theme;
  const t = Math.min(bat.age / SWING_TIME, 1);
  // Squash and stretch: long and thin mid-swing, squashed on impact.
  const stretch = Math.sin(t * Math.PI);
  const impact = t > 0.6 ? (t - 0.6) / 0.4 : 0;
  const scaleX = 1 + 0.35 * stretch - 0.25 * impact;
  const scaleY = 1 - 0.25 * stretch + 0.35 * impact;

  ctx.save();
  ctx.translate(bat.x + 70, bat.y + 40);
  ctx.rotate(-1.1 + t * 1.6);
  ctx.scale(scaleX, scaleY);
  ctx.fillStyle = colors.wood;
  ctx.fillRect(-90, -6, 50, 12);
  ctx.fillStyle = colors.accent;
  ctx.beginPath();
  ctx.ellipse(-90, 0, 30, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function draw(ctx: CanvasRenderingContext2D, state: WhackAClownState) {
  const { colors } = theme;

  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.save();
  if (state.shake > 0) {
    const amount = 8 * (state.shake / SHAKE_TIME);
    ctx.translate((Math.random() - 0.5) * amount, (Math.random() - 0.5) * amount);
  }

  // Booth awning and back wall.
  const stripe = WIDTH / 16;
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? colors.stripeA : colors.stripeB;
    ctx.fillRect(i * stripe, 0, stripe, 40);
  }
  ctx.fillStyle = colors.surface;
  ctx.fillRect(0, 40, WIDTH, HOLE_Y - 40);

  // Stains on the booth: a blob with drips running down, fading out.
  for (const splat of state.splats) {
    const life = splat.age / SPLAT_LIFE;
    ctx.globalAlpha = 0.85 * (1 - life);
    ctx.fillStyle = colors[splat.color];
    ctx.beginPath();
    ctx.arc(splat.x, splat.y, splat.radius, 0, Math.PI * 2);
    ctx.fill();
    const drip = Math.min(splat.age * 60, 80);
    for (const offset of [-0.5, 0, 0.45]) {
      const dx = splat.x + offset * splat.radius;
      ctx.fillRect(dx - 4, splat.y, 8, splat.radius * 0.6 + drip * (1 + offset));
      ctx.beginPath();
      ctx.arc(dx, splat.y + splat.radius * 0.6 + drip * (1 + offset), 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Holes, then the clowns rising out of them.
  for (const hole of state.holes) {
    ctx.fillStyle = colors.background;
    ctx.beginPath();
    ctx.ellipse(hole.x, hole.y, CLOWN_RADIUS + 14, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    if (hole.clown) drawClown(ctx, hole, hole.clown);
  }

  // Counter at the front of the booth.
  ctx.fillStyle = colors.wood;
  ctx.fillRect(0, HOLE_Y + 8, WIDTH, HEIGHT - HOLE_Y - 8);

  for (const p of state.particles) {
    ctx.globalAlpha = 1 - p.age / p.life;
    ctx.fillStyle = colors[p.color];
    if (p.kind === 'confetti') {
      ctx.fillRect(p.x, p.y, p.size, p.size * 0.5);
    } else {
      const size = p.kind === 'dust' ? p.size * (1 + p.age / p.life) : p.size;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  if (state.bat) drawBat(ctx, state.bat);
  ctx.restore();

  ctx.fillStyle = colors.text;
  ctx.font = canvasFont('body', 'bold');
  ctx.textAlign = 'left';
  ctx.fillText(`Score ${state.score}`, 16, HEIGHT - 20);
  if (state.combo >= COMBO_SIZE) {
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.accent;
    ctx.fillText(`Combo x${state.combo}!`, WIDTH / 2, HEIGHT - 20);
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = colors.text;
  ctx.fillText(`Time ${Math.ceil(ROUND_TIME - state.time)}`, WIDTH - 16, HEIGHT - 20);

  if (state.phase === 'over') {
    ctx.fillStyle = colors.background;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.accent;
    ctx.font = canvasFont('title', 'bold');
    ctx.fillText(`Time's up! You scored ${state.score}`, WIDTH / 2, HEIGHT / 2);
    ctx.fillStyle = colors.text;
    ctx.font = canvasFont('body');
    ctx.fillText('Click to play again', WIDTH / 2, HEIGHT / 2 + 40);
  }
}

export const whackAClown: CarnivalGame = {
  id: 'whack-a-clown',
  name: 'Whack-a-Clown',
  description: 'Bop the clowns with a foam bat before they duck. Quick hits score more.',

  start(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;

    let state = createState();
    let scoreRecorded = false;

    const onDown = (event: PointerEvent) => {
      if (state.phase === 'over') {
        state = createState();
        scoreRecorded = false;
        return;
      }
      const rect = canvas.getBoundingClientRect();
      swing(
        state,
        ((event.clientX - rect.left) / rect.width) * WIDTH,
        ((event.clientY - rect.top) / rect.height) * HEIGHT,
      );
    };
    canvas.addEventListener('pointerdown', onDown);

    let frame = 0;
    let last = performance.now();
    const loop = (time: number) => {
      // Cap the step so a background tab doesn't teleport everything.
      const dt = Math.min((time - last) / 1000, 0.05);
      last = time;
      step(state, dt);
      if (state.phase === 'over' && !scoreRecorded) {
        recordScore(whackAClown.id, state.score);
        scoreRecorded = true;
      }
      draw(ctx, state);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener('pointerdown', onDown);
    };
  },
};

export default whackAClown;
