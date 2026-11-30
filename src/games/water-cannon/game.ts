import { canvasFont, recordScore, theme, type CarnivalGame } from '../../carnival';

const { width: WIDTH, height: HEIGHT } = theme.canvas;

export const TANK_SIZE = 15;
export const SHOT_SPEED = 700;
export const CANNON = { x: WIDTH / 2, y: HEIGHT - 30 } as const;
const RAILS = [
  { y: 110, speed: 180, radius: 22 },
  { y: 200, speed: -120, radius: 28 },
  { y: 290, speed: 60, radius: 34 },
];
const TARGETS_PER_RAIL = 3;

/** The paint colours a shot can have, all from the carnival's theme. */
export const PAINTS = [
  theme.colors.stripeA,
  theme.colors.accent,
  theme.colors.water,
  theme.colors.muted,
] as const;
/** Most splats a target carries; the oldest fades out first. */
export const MAX_TARGET_SPLATS = 3;
/** Most spray dots in the air at once, so slow laptops keep up. */
export const MAX_PARTICLES = 80;
export const SPRAY_DOTS = 8;
export const WOBBLE_TIME = 0.4;
const PARTICLE_LIFE = 0.5;
/** Misses splat on the back wall no higher than just under the awning. */
const WALL_TOP = 60;

/** A blob of paint: a main circle with smaller blobs around it, and drips on the wall. */
export interface Splat {
  /** On a target, relative to its centre; on the wall, a canvas position. */
  x: number;
  y: number;
  radius: number;
  color: string;
  blobs: { dx: number; dy: number; r: number }[];
  drips: { dx: number; length: number; width: number }[];
}

export interface Target {
  x: number;
  y: number;
  radius: number;
  /** Pixels per second; negative moves left. */
  speed: number;
  splats: Splat[];
  /** Seconds of wobble left after a hit. */
  wobble: number;
}

export interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
}

/** A spray dot flying off a hit. */
export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  color: string;
}

export interface WaterCannonState {
  targets: Target[];
  shots: Shot[];
  particles: Particle[];
  /** Splats from misses, kept until the round ends. */
  wallSplats: Splat[];
  tank: number;
  score: number;
  phase: 'playing' | 'over';
}

export function createState(): WaterCannonState {
  const spacing = WIDTH / TARGETS_PER_RAIL;
  const targets = RAILS.flatMap((rail) =>
    Array.from({ length: TARGETS_PER_RAIL }, (_, i) => ({
      x: spacing * i + spacing / 2,
      y: rail.y,
      radius: rail.radius,
      speed: rail.speed,
      splats: [],
      wobble: 0,
    })),
  );
  return {
    targets,
    shots: [],
    particles: [],
    wallSplats: [],
    tank: TANK_SIZE,
    score: 0,
    phase: 'playing',
  };
}

/** Faster targets are worth more: 10 points per 60 px/s, rounded up. */
export function scoreForHit(target: Target): number {
  return 10 * Math.ceil(Math.abs(target.speed) / 60);
}

export function isHit(shot: Shot, target: Target): boolean {
  return Math.hypot(shot.x - target.x, shot.y - target.y) <= target.radius;
}

export function randomPaint(random: () => number = Math.random): string {
  return PAINTS[Math.min(Math.floor(random() * PAINTS.length), PAINTS.length - 1)];
}

/** Builds a splat at (x, y). Drips only run down the wall, so targets get none. */
export function makeSplat(
  x: number,
  y: number,
  radius: number,
  color: string,
  withDrips: boolean,
  random: () => number = Math.random,
): Splat {
  const blobs = Array.from({ length: 5 }, (_, i) => {
    const angle = (i / 5) * Math.PI * 2 + random();
    const distance = radius * (0.7 + random() * 0.5);
    return {
      dx: Math.cos(angle) * distance,
      dy: Math.sin(angle) * distance,
      r: radius * (0.25 + random() * 0.2),
    };
  });
  const drips = withDrips
    ? Array.from({ length: 3 }, () => ({
        dx: (random() - 0.5) * radius * 1.2,
        length: radius * (0.8 + random() * 1.6),
        width: 2 + random() * 3,
      }))
    : [];
  return { x, y, radius, color, blobs, drips };
}

/** Adds a burst of spray dots, dropping the oldest past MAX_PARTICLES. */
export function spray(
  state: WaterCannonState,
  x: number,
  y: number,
  color: string,
  random: () => number = Math.random,
): void {
  for (let i = 0; i < SPRAY_DOTS; i++) {
    const angle = random() * Math.PI * 2;
    const speed = 80 + random() * 140;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      age: 0,
      color,
    });
  }
  if (state.particles.length > MAX_PARTICLES) {
    state.particles.splice(0, state.particles.length - MAX_PARTICLES);
  }
}

/** Splats a target where the shot hit it, keeping its newest MAX_TARGET_SPLATS. */
export function splatTarget(target: Target, shot: Shot, random: () => number = Math.random): void {
  target.splats.push(
    makeSplat(
      shot.x - target.x,
      shot.y - target.y,
      target.radius * 0.45,
      shot.color,
      false,
      random,
    ),
  );
  if (target.splats.length > MAX_TARGET_SPLATS) target.splats.shift();
  target.wobble = WOBBLE_TIME;
}

/** Splats the back wall where a missed shot left the booth. */
export function splatWall(
  state: WaterCannonState,
  shot: Shot,
  random: () => number = Math.random,
): void {
  const x = Math.min(Math.max(shot.x, 20), WIDTH - 20);
  const y = Math.max(shot.y, WALL_TOP);
  state.wallSplats.push(makeSplat(x, y, 14, shot.color, true, random));
}

/** Fires one shot of paint towards the aim point. Returns false if nothing fired. */
export function fire(
  state: WaterCannonState,
  aimX: number,
  aimY: number,
  random: () => number = Math.random,
): boolean {
  if (state.phase !== 'playing' || state.tank === 0) return false;
  const dx = aimX - CANNON.x;
  const dy = Math.min(aimY - CANNON.y, -1);
  const length = Math.hypot(dx, dy);
  state.shots.push({
    x: CANNON.x,
    y: CANNON.y,
    vx: (dx / length) * SHOT_SPEED,
    vy: (dy / length) * SHOT_SPEED,
    color: randomPaint(random),
  });
  state.tank -= 1;
  return true;
}

/** Advances the game by `dt` seconds. */
export function step(
  state: WaterCannonState,
  dt: number,
  random: () => number = Math.random,
): void {
  for (const target of state.targets) {
    target.x += target.speed * dt;
    if (target.x > WIDTH + target.radius) target.x = -target.radius;
    if (target.x < -target.radius) target.x = WIDTH + target.radius;
    target.wobble = Math.max(0, target.wobble - dt);
  }

  const remaining: Shot[] = [];
  for (const shot of state.shots) {
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    const target = state.targets.find((t) => isHit(shot, t));
    if (target) {
      state.score += scoreForHit(target);
      splatTarget(target, shot, random);
      spray(state, shot.x, shot.y, shot.color, random);
      // Send the splatted target back to the start of its rail.
      target.x = target.speed > 0 ? -target.radius : WIDTH + target.radius;
    } else if (shot.y > -10 && shot.x > -10 && shot.x < WIDTH + 10) {
      remaining.push(shot);
    } else {
      splatWall(state, shot, random);
    }
  }
  state.shots = remaining;

  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 400 * dt;
    particle.age += dt;
  }
  state.particles = state.particles.filter((p) => p.age < PARTICLE_LIFE);

  if (state.tank === 0 && state.shots.length === 0) state.phase = 'over';
}

function drawSplat(ctx: CanvasRenderingContext2D, splat: Splat, x: number, y: number) {
  ctx.fillStyle = splat.color;
  ctx.beginPath();
  ctx.arc(x, y, splat.radius, 0, Math.PI * 2);
  for (const blob of splat.blobs) {
    ctx.moveTo(x + blob.dx + blob.r, y + blob.dy);
    ctx.arc(x + blob.dx, y + blob.dy, blob.r, 0, Math.PI * 2);
  }
  ctx.fill();
  for (const drip of splat.drips) {
    const dripX = x + drip.dx;
    ctx.fillRect(dripX - drip.width / 2, y, drip.width, drip.length);
    ctx.beginPath();
    ctx.arc(dripX, y + drip.length, drip.width * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The back wall's lasting splats, painted once onto an offscreen canvas. */
interface WallLayer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  splats: Splat[];
  painted: number;
}

function updateWallLayer(wall: WallLayer, splats: Splat[]) {
  if (wall.splats !== splats) {
    // A new round: wipe the wall.
    wall.ctx.clearRect(0, 0, WIDTH, HEIGHT);
    wall.splats = splats;
    wall.painted = 0;
  }
  for (; wall.painted < splats.length; wall.painted++) {
    const splat = splats[wall.painted];
    drawSplat(wall.ctx, splat, splat.x, splat.y);
  }
}

function draw(
  ctx: CanvasRenderingContext2D,
  state: WaterCannonState,
  aim: { x: number; y: number },
  wall: WallLayer,
) {
  const { colors } = theme;

  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  updateWallLayer(wall, state.wallSplats);
  ctx.drawImage(wall.canvas, 0, 0);

  // Booth awning.
  const stripe = WIDTH / 16;
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? colors.stripeA : colors.stripeB;
    ctx.fillRect(i * stripe, 0, stripe, 40);
  }

  for (const rail of RAILS) {
    ctx.fillStyle = colors.wood;
    ctx.fillRect(0, rail.y + rail.radius + 4, WIDTH, 6);
  }

  for (const target of state.targets) {
    ctx.save();
    ctx.translate(target.x, target.y);
    if (target.wobble > 0) {
      const left = target.wobble / WOBBLE_TIME;
      ctx.rotate(Math.sin(left * Math.PI * 6) * 0.25 * left);
    }
    ctx.fillStyle = colors.stripeB;
    ctx.beginPath();
    ctx.arc(0, 0, target.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = colors.stripeA;
    ctx.beginPath();
    ctx.arc(0, 0, target.radius * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = colors.stripeB;
    ctx.beginPath();
    ctx.arc(0, 0, target.radius * 0.25, 0, Math.PI * 2);
    ctx.fill();
    if (target.splats.length > 0) {
      // Keep the paint on the target's face.
      ctx.beginPath();
      ctx.arc(0, 0, target.radius, 0, Math.PI * 2);
      ctx.clip();
      for (const splat of target.splats) drawSplat(ctx, splat, splat.x, splat.y);
    }
    ctx.restore();
  }

  for (const shot of state.shots) {
    ctx.fillStyle = shot.color;
    ctx.beginPath();
    ctx.arc(shot.x, shot.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const particle of state.particles) {
    ctx.fillStyle = particle.color;
    ctx.fillRect(particle.x - 2, particle.y - 2, 4, 4);
  }

  // Cannon, pointing at the aim.
  const angle = Math.atan2(Math.min(aim.y - CANNON.y, -1), aim.x - CANNON.x);
  ctx.save();
  ctx.translate(CANNON.x, CANNON.y);
  ctx.rotate(angle);
  ctx.fillStyle = colors.accent;
  ctx.fillRect(0, -8, 46, 16);
  ctx.restore();
  ctx.fillStyle = colors.surface;
  ctx.beginPath();
  ctx.arc(CANNON.x, CANNON.y, 20, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = colors.text;
  ctx.font = canvasFont('body', 'bold');
  ctx.textAlign = 'left';
  ctx.fillText(`Score ${state.score}`, 16, HEIGHT - 20);
  ctx.textAlign = 'right';
  ctx.fillText(`Paint ${state.tank}/${TANK_SIZE}`, WIDTH - 16, HEIGHT - 20);

  if (state.phase === 'over') {
    ctx.fillStyle = colors.background;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.accent;
    ctx.font = canvasFont('title', 'bold');
    ctx.fillText(`Out of paint! You scored ${state.score}`, WIDTH / 2, HEIGHT / 2);
    ctx.fillStyle = colors.text;
    ctx.font = canvasFont('body');
    ctx.fillText('Click to play again', WIDTH / 2, HEIGHT / 2 + 40);
  }
}

export const waterCannon: CarnivalGame = {
  id: 'water-cannon',
  name: 'Water Cannon',
  description: 'Splat the targets with paint before you run out. Faster targets score more.',

  start(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;

    const wallCanvas = document.createElement('canvas');
    wallCanvas.width = WIDTH;
    wallCanvas.height = HEIGHT;
    const wallCtx = wallCanvas.getContext('2d');
    if (!wallCtx) throw new Error('Canvas 2D is not available');

    let state = createState();
    let scoreRecorded = false;
    const wall: WallLayer = {
      canvas: wallCanvas,
      ctx: wallCtx,
      splats: state.wallSplats,
      painted: 0,
    };
    const aim = { x: WIDTH / 2, y: 0 };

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
        fire(state, aim.x, aim.y);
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
        recordScore(waterCannon.id, state.score);
        scoreRecorded = true;
      }
      draw(ctx, state, aim, wall);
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

export default waterCannon;
