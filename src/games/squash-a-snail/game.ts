import { canvasFont, recordScore, theme, type CarnivalGame } from '../../carnival';

const { width: WIDTH, height: HEIGHT } = theme.canvas;

type Random = () => number;

export const ROUND_TIME = 45;
/** Snails that reach the cake before the round ends it. */
export const MAX_ESCAPES = 3;
/** The middle of each lane, top to bottom. */
export const LANES = [150, 235, 320, 405] as const;
/** Where creatures start, just off the left of the booth. */
export const START_X = -30;
/** A snail whose head gets this far right has reached the cake. */
export const CAKE_X = 680;
/** How close to a creature's middle the boot has to land to stomp it. */
export const HIT_RADIUS = 32;
/** Points for every 30 px/s of a snail's speed, rounded up. */
export const POINTS_PER_SPEED = 10;
export const GOLDEN_POINTS = 100;
export const LADYBUG_PENALTY = 25;
/** Chances that a new creature is a golden snail, or a ladybug. */
export const GOLDEN_CHANCE = 0.08;
export const LADYBUG_CHANCE = 0.2;
/** Squashes less than this many seconds apart build a combo. */
export const COMBO_WINDOW = 0.8;
/** From this many quick squashes on, each one gives confetti and a bigger splat. */
export const COMBO_SIZE = 3;
/** Pixels between the dots of paint a snail's trail is made of. */
export const TRAIL_SPACING = 4;
export const BOOT_TIME = 0.3;
export const SHAKE_TIME = 0.2;
export const MAX_PARTICLES = 150;
export const MAX_SHELLS = 8;
export const MAX_POPS = 6;
/** Seconds a shell lies flat with stars round it before it goes. */
export const SHELL_LIFE = 1.2;
const POP_LIFE = 0.8;
const GRAVITY = 900;

export type CreatureKind = 'snail' | 'golden' | 'ladybug';

export interface Creature {
  kind: CreatureKind;
  x: number;
  y: number;
  /** Pixels per second, always to the right. */
  speed: number;
  /** Its paint colour, which its trail and its splat are painted in. */
  color: string;
  /** Where it last left a dot of trail. */
  trailX: number;
}

/** A dot of shiny paint a snail leaves behind. */
export interface TrailMark {
  kind: 'trail';
  x: number;
  y: number;
  color: string;
}

/** A splat of paint: a main blob with smaller blobs round it and spray dots further out. */
export interface SplatMark {
  kind: 'splat';
  x: number;
  y: number;
  radius: number;
  color: string;
  blobs: { dx: number; dy: number; r: number }[];
  spray: { dx: number; dy: number; r: number }[];
}

/** The print a missed stomp leaves on the booth floor. */
export interface PrintMark {
  kind: 'print';
  x: number;
  y: number;
}

/** What stays on the booth floor until the round ends. */
export type Mark = TrailMark | SplatMark | PrintMark;

/** A snail's shell, popped off by a squash. It spins, lands flat and shows stars. */
export interface Shell {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  /** The floor it lands on. */
  groundY: number;
  color: string;
  /** Seconds since it landed, or null while it is still in the air. */
  landedAge: number | null;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
  kind: 'spray' | 'confetti' | 'dust';
}

/** A score that floats up from a stomp. */
export interface Pop {
  x: number;
  y: number;
  points: number;
  age: number;
}

export interface Boot {
  x: number;
  y: number;
  age: number;
}

export interface SquashASnailState {
  creatures: Creature[];
  /** Trails, splats and boot prints, oldest first, kept until the round ends. */
  marks: Mark[];
  shells: Shell[];
  particles: Particle[];
  pops: Pop[];
  boot: Boot | null;
  score: number;
  /** Seconds since the round started. */
  time: number;
  /** Seconds until the next creature sets off. */
  nextSpawn: number;
  /** Snails that have reached the cake. */
  escaped: number;
  /** Quick squashes in a row. */
  combo: number;
  /** The round time of the last squash, or null before the first. */
  lastSquashAt: number | null;
  /** Seconds of screen shake left. */
  shake: number;
  phase: 'playing' | 'over';
}

export function createState(): SquashASnailState {
  return {
    creatures: [],
    marks: [],
    shells: [],
    particles: [],
    pops: [],
    boot: null,
    score: 0,
    time: 0,
    nextSpawn: 0.5,
    escaped: 0,
    combo: 0,
    lastSquashAt: null,
    shake: 0,
    phase: 'playing',
  };
}

/** How far through the round we are, from 0 at the start to 1 at the end. */
function progress(time: number): number {
  return Math.min(Math.max(time / ROUND_TIME, 0), 1);
}

/** Seconds between creatures: 1.4 at the start of the round, down to 0.45 at the end. */
export function spawnInterval(time: number): number {
  return 1.4 - 0.95 * progress(time);
}

/** A creature's base speed: 40 px/s at the start of the round, up to 120 px/s at the end. */
export function baseSpeedAt(time: number): number {
  return 40 + 80 * progress(time);
}

/** Picks what sets off next: now and then a golden snail, sometimes a ladybug, mostly snails. */
export function pickKind(random: Random = Math.random): CreatureKind {
  const roll = random();
  if (roll < GOLDEN_CHANCE) return 'golden';
  if (roll < GOLDEN_CHANCE + LADYBUG_CHANCE) return 'ladybug';
  return 'snail';
}

/** Picks one of the theme's paint colours. */
export function randomPaint(random: Random = Math.random): string {
  return theme.paints[
    Math.min(Math.floor(random() * theme.paints.length), theme.paints.length - 1)
  ];
}

/** Sends a new creature off from the left, in a random lane. */
export function spawnCreature(state: SquashASnailState, random: Random = Math.random): Creature {
  const kind = pickKind(random);
  const lane = LANES[Math.min(Math.floor(random() * LANES.length), LANES.length - 1)];
  const speed = (baseSpeedAt(state.time) + random() * 30) * (kind === 'golden' ? 1.3 : 1);
  const color =
    kind === 'golden'
      ? theme.colors.accent
      : kind === 'ladybug'
        ? theme.colors.danger
        : randomPaint(random);
  const creature = { kind, x: START_X, y: lane, speed, color, trailX: START_X };
  state.creatures.push(creature);
  return creature;
}

/**
 * Points for stomping a creature: a snail scores 10 for every 30 px/s of its
 * speed, rounded up; a golden snail scores 100; a ladybug loses 25.
 */
export function pointsFor(creature: Creature): number {
  if (creature.kind === 'golden') return GOLDEN_POINTS;
  if (creature.kind === 'ladybug') return -LADYBUG_PENALTY;
  return POINTS_PER_SPEED * Math.ceil(creature.speed / 30);
}

/** The creature a stomp at (x, y) lands on, the closest one if two are near. */
export function creatureAt(
  creatures: readonly Creature[],
  x: number,
  y: number,
): Creature | undefined {
  let best: Creature | undefined;
  let bestDistance = HIT_RADIUS;
  for (const creature of creatures) {
    const distance = Math.hypot(x - creature.x, y - creature.y);
    if (distance <= bestDistance) {
      best = creature;
      bestDistance = distance;
    }
  }
  return best;
}

/** Builds a splat at (x, y). A combo splat is bigger. */
export function makeSplat(
  x: number,
  y: number,
  color: string,
  big: boolean,
  random: Random = Math.random,
): SplatMark {
  const radius = big ? 34 : 22;
  const blobs = Array.from({ length: 7 }, (_, i) => {
    const angle = (i / 7) * Math.PI * 2 + random() * 0.5;
    const reach = radius * (0.6 + random() * 0.5);
    return {
      dx: Math.cos(angle) * reach,
      dy: Math.sin(angle) * reach * 0.6,
      r: radius * (0.3 + random() * 0.2),
    };
  });
  const spray = Array.from({ length: big ? 16 : 10 }, () => {
    const angle = random() * Math.PI * 2;
    const reach = radius * (1.3 + random() * 1.1);
    return {
      dx: Math.cos(angle) * reach,
      dy: Math.sin(angle) * reach * 0.6,
      r: 2 + random() * 3,
    };
  });
  return { kind: 'splat', x, y, radius, color, blobs, spray };
}

/** Adds particles, dropping the oldest so there are never more than MAX_PARTICLES. */
export function addParticles(state: SquashASnailState, particles: Particle[]): void {
  state.particles.push(...particles);
  if (state.particles.length > MAX_PARTICLES) {
    state.particles.splice(0, state.particles.length - MAX_PARTICLES);
  }
}

function burst(
  x: number,
  y: number,
  count: number,
  kind: Particle['kind'],
  colors: readonly string[],
  random: Random,
): Particle[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = random() * Math.PI * 2;
    const speed = kind === 'dust' ? 40 + random() * 60 : 150 + random() * 250;
    return {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (kind === 'confetti' ? 250 : kind === 'dust' ? 30 : 100),
      age: 0,
      life: kind === 'dust' ? 0.5 : 0.6 + random() * 0.4,
      size: kind === 'dust' ? 6 + random() * 6 : 3 + random() * 3,
      color: colors[i % colors.length],
      kind,
    };
  });
}

function addPop(state: SquashASnailState, x: number, y: number, points: number): void {
  state.pops.push({ x, y, points, age: 0 });
  if (state.pops.length > MAX_POPS) state.pops.splice(0, state.pops.length - MAX_POPS);
}

/** Pops a squashed snail's shell off into the air, spinning. */
export function popShell(
  state: SquashASnailState,
  creature: Creature,
  random: Random = Math.random,
): void {
  state.shells.push({
    x: creature.x,
    y: creature.y,
    vx: (random() - 0.5) * 160,
    vy: -380 - random() * 120,
    angle: 0,
    spin: (random() < 0.5 ? -1 : 1) * (8 + random() * 6),
    groundY: creature.y + 6,
    color: creature.color,
    landedAge: null,
  });
  if (state.shells.length > MAX_SHELLS) state.shells.splice(0, state.shells.length - MAX_SHELLS);
}

export type StompResult = 'squash' | 'ladybug' | 'miss';

/** Stomps the boot down at (x, y). Returns what it landed on, or null if the round is over. */
export function stomp(
  state: SquashASnailState,
  x: number,
  y: number,
  random: Random = Math.random,
): StompResult | null {
  if (state.phase !== 'playing') return null;
  state.boot = { x, y, age: 0 };
  state.shake = SHAKE_TIME;

  const creature = creatureAt(state.creatures, x, y);
  if (!creature) {
    state.marks.push({ kind: 'print', x, y });
    addParticles(state, burst(x, y + 8, 8, 'dust', [theme.colors.muted], random));
    return 'miss';
  }

  state.creatures = state.creatures.filter((c) => c !== creature);
  const points = pointsFor(creature);
  state.score = Math.max(0, state.score + points);
  addPop(state, creature.x, creature.y - 30, points);

  if (creature.kind === 'ladybug') {
    // The ladybug flies off unhurt, and the combo is over.
    state.combo = 0;
    addParticles(state, burst(creature.x, creature.y, 8, 'dust', [theme.colors.muted], random));
    return 'ladybug';
  }

  const quick = state.lastSquashAt !== null && state.time - state.lastSquashAt <= COMBO_WINDOW;
  state.combo = quick ? state.combo + 1 : 1;
  state.lastSquashAt = state.time;
  const big = state.combo >= COMBO_SIZE;

  state.marks.push(makeSplat(creature.x, creature.y, creature.color, big, random));
  addParticles(
    state,
    burst(creature.x, creature.y, big ? 24 : 14, 'spray', [creature.color], random),
  );
  if (big) {
    addParticles(
      state,
      burst(
        creature.x,
        creature.y,
        30,
        'confetti',
        [...theme.paints, theme.colors.accent, theme.colors.stripeB],
        random,
      ),
    );
  }
  popShell(state, creature, random);
  return 'squash';
}

/** Moves a creature along its lane, leaving a trail of paint if it is a snail. */
function crawl(state: SquashASnailState, creature: Creature, dt: number): void {
  creature.x += creature.speed * dt;
  if (creature.kind === 'ladybug') return;
  // The trail comes out from under the snail's tail, behind its head.
  for (; creature.trailX + TRAIL_SPACING <= creature.x; creature.trailX += TRAIL_SPACING) {
    const x = creature.trailX + TRAIL_SPACING - 16;
    if (x >= 0) state.marks.push({ kind: 'trail', x, y: creature.y + 10, color: creature.color });
  }
}

/** Advances the game by `dt` seconds. */
export function step(state: SquashASnailState, dt: number, random: Random = Math.random): void {
  state.shake = Math.max(state.shake - dt, 0);
  if (state.boot) {
    state.boot.age += dt;
    if (state.boot.age >= BOOT_TIME) state.boot = null;
  }

  for (const shell of state.shells) {
    if (shell.landedAge === null) {
      shell.vy += GRAVITY * dt;
      shell.x += shell.vx * dt;
      shell.y += shell.vy * dt;
      shell.angle += shell.spin * dt;
      if (shell.vy > 0 && shell.y >= shell.groundY) {
        shell.y = shell.groundY;
        shell.angle = 0;
        shell.landedAge = 0;
      }
    } else {
      shell.landedAge += dt;
    }
  }
  state.shells = state.shells.filter((s) => s.landedAge === null || s.landedAge < SHELL_LIFE);

  for (const particle of state.particles) {
    particle.age += dt;
    particle.vy += (particle.kind === 'dust' ? 0 : GRAVITY * 0.6) * dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
  }
  state.particles = state.particles.filter((p) => p.age < p.life);

  for (const pop of state.pops) pop.age += dt;
  state.pops = state.pops.filter((p) => p.age < POP_LIFE);

  if (state.phase !== 'playing') return;

  state.time += dt;
  // A combo is over once the next squash could no longer join it.
  if (state.lastSquashAt !== null && state.time - state.lastSquashAt > COMBO_WINDOW) {
    state.combo = 0;
  }
  state.nextSpawn -= dt;
  while (state.nextSpawn <= 0) {
    spawnCreature(state, random);
    state.nextSpawn += spawnInterval(state.time);
  }

  for (const creature of state.creatures) crawl(state, creature, dt);
  const atCake = state.creatures.filter((c) => c.x >= CAKE_X);
  state.creatures = state.creatures.filter((c) => c.x < CAKE_X);
  // Ladybugs only pass by; snails that get there eat the cake.
  state.escaped += atCake.filter((c) => c.kind !== 'ladybug').length;

  if (state.time >= ROUND_TIME || state.escaped >= MAX_ESCAPES) {
    state.time = Math.min(state.time, ROUND_TIME);
    state.phase = 'over';
  }
}

function paintMark(ctx: CanvasRenderingContext2D, mark: Mark) {
  const { colors } = theme;
  if (mark.kind === 'trail') {
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = mark.color;
    ctx.fillRect(mark.x, mark.y - 4, TRAIL_SPACING + 1, 8);
    // The shine along the top of the trail.
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = colors.stripeB;
    ctx.fillRect(mark.x, mark.y - 3, TRAIL_SPACING + 1, 2);
    ctx.globalAlpha = 1;
  } else if (mark.kind === 'splat') {
    ctx.fillStyle = mark.color;
    ctx.beginPath();
    ctx.ellipse(mark.x, mark.y, mark.radius, mark.radius * 0.6, 0, 0, Math.PI * 2);
    for (const blob of [...mark.blobs, ...mark.spray]) {
      ctx.moveTo(mark.x + blob.dx + blob.r, mark.y + blob.dy);
      ctx.arc(mark.x + blob.dx, mark.y + blob.dy, blob.r, 0, Math.PI * 2);
    }
    ctx.fill();
  } else {
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = colors.muted;
    ctx.beginPath();
    ctx.ellipse(mark.x, mark.y - 6, 12, 7, 0, 0, Math.PI * 2);
    ctx.ellipse(mark.x - 2, mark.y + 10, 9, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

/** The booth floor's lasting marks, painted once each onto an offscreen canvas. */
interface FloorLayer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  marks: Mark[];
  painted: number;
}

function updateFloor(floor: FloorLayer, marks: Mark[]) {
  if (floor.marks !== marks) {
    // A new round: wipe the floor.
    floor.ctx.clearRect(0, 0, WIDTH, HEIGHT);
    floor.marks = marks;
    floor.painted = 0;
  }
  for (; floor.painted < marks.length; floor.painted++) paintMark(floor.ctx, marks[floor.painted]);
}

function drawShellShape(ctx: CanvasRenderingContext2D, color: string, radius: number) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = theme.colors.stripeB;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let a = 0; a < Math.PI * 5; a += 0.3) {
    const r = (radius * 0.85 * a) / (Math.PI * 5);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.stroke();
}

function drawCreature(ctx: CanvasRenderingContext2D, creature: Creature, time: number) {
  const { colors } = theme;
  ctx.save();
  ctx.translate(creature.x, creature.y);
  if (creature.kind === 'ladybug') {
    ctx.fillStyle = colors.background;
    ctx.beginPath();
    ctx.arc(14, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = colors.danger;
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = colors.background;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-16, 0);
    ctx.stroke();
    ctx.fillStyle = colors.background;
    for (const [dx, dy] of [
      [-7, -6],
      [4, -6],
      [-7, 6],
      [4, 6],
    ]) {
      ctx.beginPath();
      ctx.arc(dx, dy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  // The body stretches and shrinks as it crawls.
  const stretch = 1 + Math.sin(time * 8 + creature.y) * 0.08;
  ctx.fillStyle = creature.color;
  ctx.beginPath();
  ctx.ellipse(0, 8, 24 * stretch, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Head and eye stalks.
  ctx.beginPath();
  ctx.arc(20 * stretch, 2, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = creature.color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(20 * stretch, 0);
  ctx.lineTo(24 * stretch, -14);
  ctx.moveTo(18 * stretch, 0);
  ctx.lineTo(16 * stretch, -14);
  ctx.stroke();
  ctx.fillStyle = colors.stripeB;
  for (const dx of [16, 24]) {
    ctx.beginPath();
    ctx.arc(dx * stretch, -15, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.translate(-4, -4);
  drawShellShape(ctx, creature.kind === 'golden' ? colors.accent : colors.wood, 15);
  if (creature.kind === 'golden') {
    // A glint on the golden shell.
    ctx.fillStyle = colors.stripeB;
    ctx.beginPath();
    ctx.arc(-6, -7, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? size : size * 0.45;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

function drawShell(ctx: CanvasRenderingContext2D, shell: Shell) {
  ctx.save();
  ctx.translate(shell.x, shell.y);
  if (shell.landedAge === null) {
    ctx.rotate(shell.angle);
  } else {
    // Flat on the floor, with stars going round it.
    ctx.scale(1.3, 0.45);
  }
  drawShellShape(ctx, theme.colors.wood, 13);
  ctx.restore();
  if (shell.landedAge !== null) {
    ctx.fillStyle = theme.colors.accent;
    for (let i = 0; i < 3; i++) {
      const a = shell.landedAge * 5 + (i / 3) * Math.PI * 2;
      drawStar(ctx, shell.x + Math.cos(a) * 22, shell.y - 16 + Math.sin(a) * 7, 6);
    }
  }
}

function drawBoot(ctx: CanvasRenderingContext2D, x: number, y: number, age: number | null) {
  const { colors } = theme;
  // Coming down it stretches tall, on impact it squashes wide, then it lifts.
  let lift = 40;
  let sx = 1;
  let sy = 1;
  if (age !== null) {
    const t = age / BOOT_TIME;
    if (t < 0.3) {
      lift = 40 * (1 - t / 0.3);
      sx = 0.85;
      sy = 1.2;
    } else if (t < 0.6) {
      lift = 0;
      sx = 1.3;
      sy = 0.7;
    } else {
      lift = 40 * ((t - 0.6) / 0.4);
    }
  }
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = colors.background;
  ctx.beginPath();
  ctx.ellipse(x, y + 4, 22, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(x, y - lift);
  ctx.scale(sx, sy);
  ctx.fillStyle = colors.water;
  ctx.fillRect(-14, -70, 28, 64);
  ctx.beginPath();
  ctx.ellipse(6, -10, 22, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colors.surface;
  ctx.fillRect(-18, -2, 46, 8);
  ctx.fillStyle = colors.stripeB;
  ctx.fillRect(-14, -70, 28, 6);
  ctx.restore();
}

function drawCake(ctx: CanvasRenderingContext2D) {
  const { colors } = theme;
  const x = CAKE_X + 20;
  const tiers = [
    { y: 340, width: 90, height: 110 },
    { y: 240, width: 72, height: 100 },
    { y: 140, width: 54, height: 100 },
  ];
  for (const tier of tiers) {
    ctx.fillStyle = colors.stripeB;
    ctx.fillRect(x, tier.y, tier.width, tier.height);
    ctx.fillStyle = colors.paintPink;
    ctx.fillRect(x, tier.y, tier.width, 12);
    for (let dx = 6; dx < tier.width; dx += 14) {
      ctx.beginPath();
      ctx.arc(x + dx, tier.y + 12, 5, 0, Math.PI);
      ctx.fill();
    }
  }
  ctx.fillStyle = colors.stripeA;
  ctx.fillRect(x + 24, 115, 6, 25);
  ctx.fillStyle = colors.accent;
  ctx.beginPath();
  ctx.ellipse(x + 27, 108, 5, 8, 0, 0, Math.PI * 2);
  ctx.fill();
}

function draw(
  ctx: CanvasRenderingContext2D,
  state: SquashASnailState,
  aim: { x: number; y: number },
  floor: FloorLayer,
) {
  const { colors } = theme;

  ctx.save();
  if (state.shake > 0) {
    const amount = 6 * (state.shake / SHAKE_TIME);
    ctx.translate((Math.random() - 0.5) * amount, (Math.random() - 0.5) * amount);
  }

  ctx.fillStyle = colors.background;
  ctx.fillRect(-10, -10, WIDTH + 20, HEIGHT + 20);
  for (const lane of LANES) {
    ctx.fillStyle = colors.surface;
    ctx.fillRect(0, lane - 30, WIDTH, 60);
  }

  updateFloor(floor, state.marks);
  ctx.drawImage(floor.canvas, 0, 0);

  drawCake(ctx);

  // Booth awning.
  const stripe = WIDTH / 16;
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? colors.stripeA : colors.stripeB;
    ctx.fillRect(i * stripe, 0, stripe, 40);
  }

  for (const creature of state.creatures) drawCreature(ctx, creature, state.time);
  for (const shell of state.shells) drawShell(ctx, shell);

  for (const particle of state.particles) {
    ctx.globalAlpha = particle.kind === 'dust' ? 0.5 * (1 - particle.age / particle.life) : 1;
    ctx.fillStyle = particle.color;
    if (particle.kind === 'confetti') {
      ctx.fillRect(particle.x, particle.y, particle.size * 1.6, particle.size);
    } else {
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  ctx.textAlign = 'center';
  ctx.font = canvasFont('body', 'bold');
  for (const pop of state.pops) {
    ctx.globalAlpha = 1 - pop.age / POP_LIFE;
    ctx.fillStyle = pop.points < 0 ? colors.danger : colors.accent;
    ctx.fillText(pop.points < 0 ? `${pop.points}` : `+${pop.points}`, pop.x, pop.y - pop.age * 40);
  }
  ctx.globalAlpha = 1;

  if (state.phase === 'playing') {
    if (state.boot) drawBoot(ctx, state.boot.x, state.boot.y, state.boot.age);
    else drawBoot(ctx, aim.x, aim.y, null);
  }
  ctx.restore();

  ctx.fillStyle = colors.text;
  ctx.font = canvasFont('body', 'bold');
  ctx.textAlign = 'left';
  ctx.fillText(`Score ${state.score}`, 16, 70);
  ctx.textAlign = 'center';
  ctx.fillText(`Time ${Math.ceil(ROUND_TIME - state.time)}`, WIDTH / 2, 70);
  ctx.textAlign = 'right';
  ctx.fillText(`Cake bites ${state.escaped}/${MAX_ESCAPES}`, WIDTH - 16, 70);
  if (state.combo >= COMBO_SIZE) {
    ctx.fillStyle = colors.accent;
    ctx.textAlign = 'left';
    ctx.fillText(`Combo x${state.combo}!`, 16, HEIGHT - 16);
  }

  if (state.phase === 'over') {
    ctx.fillStyle = colors.background;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.accent;
    ctx.font = canvasFont('title', 'bold');
    const why = state.escaped >= MAX_ESCAPES ? 'The snails got the cake!' : "Time's up!";
    ctx.fillText(why, WIDTH / 2, HEIGHT / 2 - 20);
    ctx.fillText(`You scored ${state.score}`, WIDTH / 2, HEIGHT / 2 + 20);
    ctx.fillStyle = colors.text;
    ctx.font = canvasFont('body');
    ctx.fillText('Click to play again', WIDTH / 2, HEIGHT / 2 + 60);
  }
}

export const squashASnail: CarnivalGame = {
  id: 'squash-a-snail',
  name: 'Squash-a-Snail',
  description:
    'Stomp the paint snails before they reach the cake. Golden snails score big; spare the ladybugs.',

  start(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;

    const floorCanvas = document.createElement('canvas');
    floorCanvas.width = WIDTH;
    floorCanvas.height = HEIGHT;
    const floorCtx = floorCanvas.getContext('2d');
    if (!floorCtx) throw new Error('Canvas 2D is not available');

    let state = createState();
    let scoreRecorded = false;
    const floor: FloorLayer = {
      canvas: floorCanvas,
      ctx: floorCtx,
      marks: state.marks,
      painted: 0,
    };
    const aim = { x: WIDTH / 2, y: HEIGHT / 2 };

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
        stomp(state, aim.x, aim.y);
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
        recordScore(squashASnail.id, state.score);
        scoreRecorded = true;
      }
      draw(ctx, state, aim, floor);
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

export default squashASnail;
