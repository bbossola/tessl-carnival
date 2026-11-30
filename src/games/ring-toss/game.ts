import { canvasFont, recordScore, theme, type CarnivalGame } from '../../carnival';

const { width: WIDTH, height: HEIGHT } = theme.canvas;

export const RINGS_PER_ROUND = 10;
/** Seconds a ring spends in the air. */
export const FLIGHT_TIME = 0.6;
/** How far a ring's centre can land from a bottle's neck and still ring it. */
export const NECK_RADIUS = 14;
/** How far, in pixels, the throwing hand sways left and right of the aim. */
export const SWAY = 30;
/** Seconds for one full sway of the hand. */
export const SWAY_PERIOD = 1.6;
export const THROWER = { x: WIDTH / 2, y: HEIGHT - 40 } as const;
const COLUMNS = 5;
/** Back row first. Bottles further back score more. */
const ROWS = [
  { y: 110, points: 30 },
  { y: 180, points: 20 },
  { y: 250, points: 10 },
];

export interface Bottle {
  x: number;
  /** Where the neck is: the point a ring has to land on. */
  y: number;
  points: number;
  /** Rings that have landed on this bottle so far. */
  rings: number;
}

export interface Ring {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  /** Seconds since it was thrown. */
  age: number;
}

export interface Miss {
  x: number;
  y: number;
}

export interface RingTossState {
  bottles: Bottle[];
  rings: Ring[];
  misses: Miss[];
  ringsLeft: number;
  score: number;
  /** Seconds since the round started; drives the hand's sway. */
  time: number;
  phase: 'playing' | 'over';
}

export function createState(): RingTossState {
  const spacing = 90;
  const left = WIDTH / 2 - (spacing * (COLUMNS - 1)) / 2;
  const bottles = ROWS.flatMap((row) =>
    Array.from({ length: COLUMNS }, (_, i) => ({
      x: left + spacing * i,
      y: row.y,
      points: row.points,
      rings: 0,
    })),
  );
  return {
    bottles,
    rings: [],
    misses: [],
    ringsLeft: RINGS_PER_ROUND,
    score: 0,
    time: 0,
    phase: 'playing',
  };
}

/** How far the hand has swayed from the aim at `time` seconds. */
export function swayAt(time: number): number {
  return Math.sin((time / SWAY_PERIOD) * Math.PI * 2) * SWAY;
}

/** The bottle a ring landing at (x, y) rings, if any. */
export function bottleAt(bottles: readonly Bottle[], x: number, y: number): Bottle | undefined {
  return bottles.find((bottle) => Math.hypot(x - bottle.x, y - bottle.y) <= NECK_RADIUS);
}

/** Throws one ring at the aim point, pushed off line by the hand's sway. Returns false if nothing was thrown. */
export function throwRing(state: RingTossState, aimX: number, aimY: number): boolean {
  if (state.phase !== 'playing' || state.ringsLeft === 0) return false;
  state.rings.push({
    fromX: THROWER.x,
    fromY: THROWER.y,
    toX: aimX + swayAt(state.time),
    toY: Math.min(aimY, THROWER.y - 1),
    age: 0,
  });
  state.ringsLeft -= 1;
  return true;
}

/** Advances the game by `dt` seconds. */
export function step(state: RingTossState, dt: number): void {
  state.time += dt;

  const flying: Ring[] = [];
  for (const ring of state.rings) {
    ring.age += dt;
    if (ring.age < FLIGHT_TIME) {
      flying.push(ring);
      continue;
    }
    const bottle = bottleAt(state.bottles, ring.toX, ring.toY);
    if (bottle) {
      bottle.rings += 1;
      state.score += bottle.points;
    } else {
      state.misses.push({ x: ring.toX, y: ring.toY });
    }
  }
  state.rings = flying;

  if (state.ringsLeft === 0 && state.rings.length === 0) state.phase = 'over';
}

/** Where a ring is in its flight, with a hop so it arcs through the air. */
function ringPosition(ring: Ring) {
  const t = Math.min(ring.age / FLIGHT_TIME, 1);
  return {
    x: ring.fromX + (ring.toX - ring.fromX) * t,
    y: ring.fromY + (ring.toY - ring.fromY) * t - Math.sin(t * Math.PI) * 80,
    scale: 1 - t * 0.4,
  };
}

function drawRing(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 0.6) {
  ctx.strokeStyle = theme.colors.accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(x, y, 20 * scale, 8 * scale, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function draw(ctx: CanvasRenderingContext2D, state: RingTossState, aim: { x: number; y: number }) {
  const { colors } = theme;

  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Booth awning.
  const stripe = WIDTH / 16;
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? colors.stripeA : colors.stripeB;
    ctx.fillRect(i * stripe, 0, stripe, 40);
  }

  // A shelf under each row of bottles, back row first so the front overlaps it.
  for (const row of ROWS) {
    ctx.fillStyle = colors.wood;
    ctx.fillRect(WIDTH / 2 - 240, row.y + 40, 480, 8);
  }

  for (const bottle of state.bottles) {
    ctx.fillStyle = colors.water;
    ctx.fillRect(bottle.x - 14, bottle.y + 12, 28, 28);
    ctx.fillRect(bottle.x - 5, bottle.y - 2, 10, 16);
    ctx.fillStyle = colors.surface;
    ctx.fillRect(bottle.x - 6, bottle.y - 6, 12, 5);
    for (let i = 0; i < Math.min(bottle.rings, 3); i++) {
      drawRing(ctx, bottle.x, bottle.y + 8 + i * 4);
    }
  }

  ctx.fillStyle = colors.muted;
  ctx.font = canvasFont('small', 'bold');
  ctx.textAlign = 'right';
  for (const row of ROWS) ctx.fillText(`${row.points}`, WIDTH / 2 - 260, row.y + 30);

  ctx.strokeStyle = colors.danger;
  ctx.lineWidth = 2;
  for (const miss of state.misses) {
    ctx.beginPath();
    ctx.moveTo(miss.x - 5, miss.y - 5);
    ctx.lineTo(miss.x + 5, miss.y + 5);
    ctx.moveTo(miss.x + 5, miss.y - 5);
    ctx.lineTo(miss.x - 5, miss.y + 5);
    ctx.stroke();
  }

  for (const ring of state.rings) {
    const { x, y, scale } = ringPosition(ring);
    drawRing(ctx, x, y, scale);
  }

  // Where a ring thrown now would land.
  if (state.phase === 'playing' && state.ringsLeft > 0) {
    const x = aim.x + swayAt(state.time);
    const y = Math.min(aim.y, THROWER.y - 1);
    ctx.strokeStyle = colors.text;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, NECK_RADIUS, 0, Math.PI * 2);
    ctx.moveTo(x - NECK_RADIUS - 4, y);
    ctx.lineTo(x + NECK_RADIUS + 4, y);
    ctx.moveTo(x, y - NECK_RADIUS - 4);
    ctx.lineTo(x, y + NECK_RADIUS + 4);
    ctx.stroke();
    drawRing(ctx, THROWER.x, THROWER.y, 1);
  }

  ctx.fillStyle = colors.text;
  ctx.font = canvasFont('body', 'bold');
  ctx.textAlign = 'left';
  ctx.fillText(`Score ${state.score}`, 16, HEIGHT - 20);
  ctx.textAlign = 'right';
  ctx.fillText(`Rings ${state.ringsLeft}/${RINGS_PER_ROUND}`, WIDTH - 16, HEIGHT - 20);

  if (state.phase === 'over') {
    ctx.fillStyle = colors.background;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.accent;
    ctx.font = canvasFont('title', 'bold');
    ctx.fillText(`Out of rings! You scored ${state.score}`, WIDTH / 2, HEIGHT / 2);
    ctx.fillStyle = colors.text;
    ctx.font = canvasFont('body');
    ctx.fillText('Click to play again', WIDTH / 2, HEIGHT / 2 + 40);
  }
}

export const ringToss: CarnivalGame = {
  id: 'ring-toss',
  name: 'Ring Toss',
  description:
    'Land rings on the bottle necks before you run out. Bottles further back score more.',

  start(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;

    let state = createState();
    let scoreRecorded = false;
    const aim = { x: WIDTH / 2, y: ROWS[1].y };

    const toCanvas = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * WIDTH,
        y: ((event.clientY - rect.top) / rect.height) * HEIGHT,
      };
    };
    const onMove = (event: PointerEvent) => Object.assign(aim, toCanvas(event));
    const onDown = (event: PointerEvent) => {
      Object.assign(aim, toCanvas(event));
      if (state.phase === 'over') {
        state = createState();
        scoreRecorded = false;
      } else {
        throwRing(state, aim.x, aim.y);
      }
    };
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerdown', onDown);

    let frame = 0;
    let last = performance.now();
    const loop = (time: number) => {
      // Cap the step so a background tab doesn't teleport everything.
      const dt = Math.min((time - last) / 1000, 0.05);
      last = time;
      step(state, dt);
      if (state.phase === 'over' && !scoreRecorded) {
        recordScore(ringToss.id, state.score);
        scoreRecorded = true;
      }
      draw(ctx, state, aim);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
    };
  },
};

export default ringToss;
