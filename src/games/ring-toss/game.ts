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
/** The paint a ring can be dipped in, all from the theme. */
export const PAINTS: readonly string[] = [
  theme.colors.stripeA,
  theme.colors.accent,
  theme.colors.water,
  theme.colors.danger,
  theme.colors.muted,
];
/** Seconds between drips from a flying ring. */
export const DRIP_INTERVAL = 0.05;
/** Seconds a drip lasts before it fades out. */
export const DRIP_LIFE = 0.4;
/** The most drips in the air at once, so slow laptops keep up. */
export const MAX_DRIPS = 40;
/** How far a splat's blobs reach from where it landed: a ringer splats bigger than a miss. */
export const SPLAT_RADIUS = { ringer: 22, miss: 12 } as const;
/** Spray dots around a splat. */
export const SPRAY_DOTS = { ringer: 8, miss: 4 } as const;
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
  /** The paint of each ring on this bottle, first ring first. */
  paints: string[];
}

export interface Ring {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  /** Seconds since it was thrown. */
  age: number;
  /** The paint it was dipped in. */
  paint: string;
  /** Seconds until it next drips. */
  nextDrip: number;
}

export interface Miss {
  x: number;
  y: number;
}

/** A circle of paint, part of a splat. */
export interface Blob {
  x: number;
  y: number;
  r: number;
}

/** Paint left where a ring landed: over the bottle for a ringer, on the floor for a miss. */
export interface Splat {
  kind: 'ringer' | 'miss';
  color: string;
  /** The body of the splat. */
  blobs: Blob[];
  /** Small spray dots flung around it. */
  dots: Blob[];
}

/** A drop of paint falling from a flying ring. */
export interface Drip {
  x: number;
  y: number;
  color: string;
  /** Seconds it has left before it fades out. */
  life: number;
}

export interface RingTossState {
  bottles: Bottle[];
  rings: Ring[];
  misses: Miss[];
  /** Every splat this round, oldest first. They stay until the round ends. */
  splats: Splat[];
  drips: Drip[];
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
      paints: [],
    })),
  );
  return {
    bottles,
    rings: [],
    misses: [],
    splats: [],
    drips: [],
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

/** A random paint from `PAINTS`. */
export function pickPaint(random: () => number = Math.random): string {
  return PAINTS[Math.min(Math.floor(random() * PAINTS.length), PAINTS.length - 1)];
}

/** A splat of `color` centred on (x, y), with blobs within its radius and spray dots just outside. */
export function makeSplat(
  kind: Splat['kind'],
  x: number,
  y: number,
  color: string,
  random: () => number = Math.random,
): Splat {
  const radius = SPLAT_RADIUS[kind];
  const blobs: Blob[] = [{ x, y, r: radius * 0.6 }];
  for (let i = 0; i < 5; i++) {
    const angle = random() * Math.PI * 2;
    const r = radius * (0.25 + random() * 0.15);
    const reach = radius - r;
    blobs.push({ x: x + Math.cos(angle) * reach, y: y + Math.sin(angle) * reach, r });
  }
  const dots: Blob[] = [];
  for (let i = 0; i < SPRAY_DOTS[kind]; i++) {
    const angle = random() * Math.PI * 2;
    const reach = radius * (1.2 + random() * 0.6);
    dots.push({
      x: x + Math.cos(angle) * reach,
      y: y + Math.sin(angle) * reach,
      r: 1 + random() * 2,
    });
  }
  return { kind, color, blobs, dots };
}

/** Throws one ring at the aim point, pushed off line by the hand's sway. Returns false if nothing was thrown. */
export function throwRing(
  state: RingTossState,
  aimX: number,
  aimY: number,
  random: () => number = Math.random,
): boolean {
  if (state.phase !== 'playing' || state.ringsLeft === 0) return false;
  state.rings.push({
    fromX: THROWER.x,
    fromY: THROWER.y,
    toX: aimX + swayAt(state.time),
    toY: Math.min(aimY, THROWER.y - 1),
    age: 0,
    paint: pickPaint(random),
    nextDrip: DRIP_INTERVAL,
  });
  state.ringsLeft -= 1;
  return true;
}

/** Adds a drip, dropping the oldest when there are already `MAX_DRIPS`. */
export function addDrip(state: RingTossState, drip: Drip): void {
  state.drips.push(drip);
  if (state.drips.length > MAX_DRIPS) state.drips.splice(0, state.drips.length - MAX_DRIPS);
}

/** Advances the game by `dt` seconds. */
export function step(state: RingTossState, dt: number, random: () => number = Math.random): void {
  state.time += dt;

  // Drips fall and fade.
  for (const drip of state.drips) {
    drip.life -= dt;
    drip.y += 120 * dt;
  }
  state.drips = state.drips.filter((drip) => drip.life > 0);

  const flying: Ring[] = [];
  for (const ring of state.rings) {
    ring.age += dt;
    if (ring.age < FLIGHT_TIME) {
      ring.nextDrip -= dt;
      if (ring.nextDrip <= 0) {
        ring.nextDrip += DRIP_INTERVAL;
        const { x, y } = ringPosition(ring);
        addDrip(state, { x: x + (random() - 0.5) * 16, y, color: ring.paint, life: DRIP_LIFE });
      }
      flying.push(ring);
      continue;
    }
    const bottle = bottleAt(state.bottles, ring.toX, ring.toY);
    if (bottle) {
      bottle.rings += 1;
      bottle.paints.push(ring.paint);
      state.score += bottle.points;
      state.splats.push(makeSplat('ringer', bottle.x, bottle.y + 14, ring.paint, random));
    } else {
      state.misses.push({ x: ring.toX, y: ring.toY });
      state.splats.push(makeSplat('miss', ring.toX, ring.toY, ring.paint, random));
    }
  }
  state.rings = flying;

  if (state.ringsLeft === 0 && state.rings.length === 0) state.phase = 'over';
}

/** Where a ring is in its flight, with a hop so it arcs through the air. */
export function ringPosition(ring: Ring) {
  const t = Math.min(ring.age / FLIGHT_TIME, 1);
  return {
    x: ring.fromX + (ring.toX - ring.fromX) * t,
    y: ring.fromY + (ring.toY - ring.fromY) * t - Math.sin(t * Math.PI) * 80,
    scale: 1 - t * 0.4,
  };
}

function drawRing(ctx: CanvasRenderingContext2D, x: number, y: number, paint: string, scale = 0.6) {
  ctx.strokeStyle = paint;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(x, y, 20 * scale, 8 * scale, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawSplat(ctx: CanvasRenderingContext2D, splat: Splat) {
  ctx.fillStyle = splat.color;
  ctx.beginPath();
  for (const blob of [...splat.blobs, ...splat.dots]) {
    ctx.moveTo(blob.x + blob.r, blob.y);
    ctx.arc(blob.x, blob.y, blob.r, 0, Math.PI * 2);
  }
  ctx.fill();
}

/**
 * The lasting splats, drawn once each onto an offscreen canvas rather than
 * every frame. Starts over when a new round brings a fresh list of splats.
 */
function createSplatLayer() {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  let drawnFrom: Splat[] | undefined;
  let drawn = 0;
  return {
    canvas,
    update(splats: Splat[]) {
      if (!ctx) return;
      if (splats !== drawnFrom) {
        ctx.clearRect(0, 0, WIDTH, HEIGHT);
        drawnFrom = splats;
        drawn = 0;
      }
      for (; drawn < splats.length; drawn++) drawSplat(ctx, splats[drawn]);
    },
  };
}

function draw(
  ctx: CanvasRenderingContext2D,
  state: RingTossState,
  aim: { x: number; y: number },
  splats: HTMLCanvasElement,
) {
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
  }

  ctx.drawImage(splats, 0, 0);

  for (const bottle of state.bottles) {
    bottle.paints
      .slice(0, 3)
      .forEach((paint, i) => drawRing(ctx, bottle.x, bottle.y + 8 + i * 4, paint));
  }

  ctx.fillStyle = colors.muted;
  ctx.font = canvasFont('small', 'bold');
  ctx.textAlign = 'right';
  for (const row of ROWS) ctx.fillText(`${row.points}`, WIDTH / 2 - 260, row.y + 30);

  for (const drip of state.drips) {
    ctx.globalAlpha = Math.max(drip.life / DRIP_LIFE, 0);
    ctx.fillStyle = drip.color;
    ctx.beginPath();
    ctx.arc(drip.x, drip.y, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const ring of state.rings) {
    const { x, y, scale } = ringPosition(ring);
    drawRing(ctx, x, y, ring.paint, scale);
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
    drawRing(ctx, THROWER.x, THROWER.y, colors.accent, 1);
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
    const splatLayer = createSplatLayer();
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
      splatLayer.update(state.splats);
      draw(ctx, state, aim, splatLayer.canvas);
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
