import { canvasFont, recordScore, theme, type CarnivalGame } from '../../carnival';

const { width: WIDTH, height: HEIGHT } = theme.canvas;

export const BALLOONS_PER_ROUND = 15;
/** Seconds a balloon spends in the air. */
export const FLIGHT_TIME = 0.5;
/** How high, in pixels, a balloon's arc rises above the straight line to the aim. */
export const ARC_HEIGHT = 120;
/** Seconds a hit target wobbles before it falls off its rail. */
export const WOBBLE_TIME = 0.5;
export const GRAVITY = 1400;
/** Hits in a row that make a rainbow splat. */
export const RAINBOW_STREAK = 3;
/** The most spray particles in the air at once. */
export const MAX_PARTICLES = 120;
const PARTICLE_LIFE = 0.5;
export const THROWER = { x: WIDTH / 2, y: HEIGHT - 30 } as const;
/** The big blank canvas at the back of the booth. Splats only paint inside it. */
export const PAINTING = { x: 20, y: 52, width: WIDTH - 40, height: HEIGHT - 120 } as const;
/** Smaller, faster rails first. */
const RAILS = [
  { y: 120, speed: 180, radius: 20 },
  { y: 220, speed: -120, radius: 28 },
  { y: 320, speed: 60, radius: 36 },
];
const TARGETS_PER_RAIL = 2;

/** The theme colours a balloon can be filled with. */
export const PAINT_COLORS: readonly string[] = [
  theme.colors.stripeA,
  theme.colors.accent,
  theme.colors.water,
  theme.colors.muted,
  theme.colors.danger,
  theme.colors.surface,
];

export interface Target {
  x: number;
  y: number;
  /** The height of its rail, where it goes back to after falling. */
  railY: number;
  radius: number;
  /** Pixels per second; negative moves left. */
  speed: number;
  phase: 'sliding' | 'wobbling' | 'falling';
  /** Seconds since it was hit, while it wobbles. */
  wobble: number;
  /** Falling speed in pixels per second. */
  vy: number;
}

export interface Balloon {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  /** Seconds since it was thrown. */
  age: number;
}

export interface Blob {
  dx: number;
  dy: number;
  radius: number;
}

export interface Drip {
  dx: number;
  width: number;
  length: number;
}

export interface Splat {
  x: number;
  y: number;
  /** One colour, or every paint colour, outermost first, for a rainbow splat. */
  colors: string[];
  rainbow: boolean;
  /** The body of the splat: overlapping circles around the centre. */
  blobs: Blob[];
  /** Runs of paint down from the splat. */
  drips: Drip[];
  /** Small dots of spray around the edge. */
  spray: Blob[];
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  age: number;
}

export interface PaintSplashState {
  targets: Target[];
  balloons: Balloon[];
  /** Every splat this round, oldest first: the painting. */
  splats: Splat[];
  particles: Particle[];
  balloonsLeft: number;
  score: number;
  /** Hits in a row since the last miss. */
  streak: number;
  /** Points from the last hit and where it landed, for the score pop. */
  lastHit: { x: number; y: number; points: number; age: number } | null;
  phase: 'playing' | 'over';
}

export function createState(): PaintSplashState {
  const spacing = WIDTH / TARGETS_PER_RAIL;
  const targets = RAILS.flatMap((rail, r) =>
    Array.from({ length: TARGETS_PER_RAIL }, (_, i) => ({
      x: spacing * i + spacing / 2 + r * 60,
      y: rail.y,
      railY: rail.y,
      radius: rail.radius,
      speed: rail.speed,
      phase: 'sliding' as const,
      wobble: 0,
      vy: 0,
    })),
  );
  return {
    targets,
    balloons: [],
    splats: [],
    particles: [],
    balloonsLeft: BALLOONS_PER_ROUND,
    score: 0,
    streak: 0,
    lastHit: null,
    phase: 'playing',
  };
}

/** Where a balloon is in its flight: along the line to the aim, lifted into an arc. */
export function balloonPosition(balloon: Balloon): { x: number; y: number } {
  const t = Math.min(balloon.age / FLIGHT_TIME, 1);
  return {
    x: balloon.fromX + (balloon.toX - balloon.fromX) * t,
    y: balloon.fromY + (balloon.toY - balloon.fromY) * t - Math.sin(t * Math.PI) * ARC_HEIGHT,
  };
}

/**
 * What a target is worth before the centre bonus: 10 points per 60 px/s of
 * speed, rounded up, plus 20 for a small target or 10 for a medium one.
 */
export function basePoints(target: Target): number {
  const speedPoints = 10 * Math.ceil(Math.abs(target.speed) / 60);
  const sizePoints = target.radius < 24 ? 20 : target.radius < 32 ? 10 : 0;
  return speedPoints + sizePoints;
}

/** Points for a balloon landing `distance` px from a target's centre; 0 for a miss. */
export function scoreForHit(target: Target, distance: number): number {
  if (distance > target.radius) return 0;
  if (distance <= target.radius / 3) return basePoints(target) * 3;
  if (distance <= (target.radius * 2) / 3) return basePoints(target) * 2;
  return basePoints(target);
}

/** The sliding target a balloon landing at (x, y) hits, if any. Targets already hit don't count. */
export function targetAt(targets: readonly Target[], x: number, y: number): Target | undefined {
  return targets.find(
    (target) =>
      target.phase === 'sliding' && Math.hypot(x - target.x, y - target.y) <= target.radius,
  );
}

/** Picks a paint colour from the theme. `random` returns a number in [0, 1). */
export function randomPaint(random: () => number = Math.random): string {
  return PAINT_COLORS[Math.floor(random() * PAINT_COLORS.length)];
}

/** Builds the shape of a splat at (x, y). A rainbow splat is bigger and uses every paint colour. */
export function createSplat(
  x: number,
  y: number,
  color: string,
  rainbow: boolean,
  random: () => number = Math.random,
): Splat {
  const size = rainbow ? 44 : 32;
  const blobs: Blob[] = [{ dx: 0, dy: 0, radius: size * 0.7 }];
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2 + random() * 0.6;
    const reach = size * (0.4 + random() * 0.35);
    blobs.push({
      dx: Math.cos(angle) * reach,
      dy: Math.sin(angle) * reach,
      radius: size * (0.25 + random() * 0.2),
    });
  }
  const drips: Drip[] = Array.from({ length: 3 }, () => ({
    dx: (random() - 0.5) * size,
    width: 4 + random() * 5,
    length: size * (0.6 + random() * 1.2),
  }));
  const spray: Blob[] = Array.from({ length: 10 }, () => {
    const angle = random() * Math.PI * 2;
    const reach = size * (1.1 + random() * 0.8);
    return { dx: Math.cos(angle) * reach, dy: Math.sin(angle) * reach, radius: 2 + random() * 3 };
  });
  return {
    x,
    y,
    colors: rainbow ? [...PAINT_COLORS] : [color],
    rainbow,
    blobs,
    drips,
    spray,
  };
}

/** Adds spray particles for a burst, keeping no more than MAX_PARTICLES in the air. */
export function addParticles(
  particles: Particle[],
  x: number,
  y: number,
  colors: readonly string[],
  count: number,
  random: () => number = Math.random,
): void {
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2;
    const speed = 120 + random() * 220;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 120,
      color: colors[i % colors.length],
      age: 0,
    });
  }
  if (particles.length > MAX_PARTICLES) particles.splice(0, particles.length - MAX_PARTICLES);
}

/** Where a balloon aimed at (x, y) can land: on the canvas, and above the thrower. */
export function clampAim(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.max(0, Math.min(x, WIDTH)),
    y: Math.max(0, Math.min(y, THROWER.y - 1)),
  };
}

/** Throws one balloon of paint at the aim point. Returns false if nothing was thrown. */
export function throwBalloon(
  state: PaintSplashState,
  aimX: number,
  aimY: number,
  color: string = randomPaint(),
): boolean {
  if (state.phase !== 'playing' || state.balloonsLeft === 0) return false;
  const to = clampAim(aimX, aimY);
  state.balloons.push({
    fromX: THROWER.x,
    fromY: THROWER.y,
    toX: to.x,
    toY: to.y,
    color,
    age: 0,
  });
  state.balloonsLeft -= 1;
  return true;
}

/** Bursts a balloon where it landed: scores any hit, and leaves a splat. */
export function burst(
  state: PaintSplashState,
  balloon: Balloon,
  random: () => number = Math.random,
): void {
  const target = targetAt(state.targets, balloon.toX, balloon.toY);
  let rainbow = false;
  if (target) {
    const points = scoreForHit(target, Math.hypot(balloon.toX - target.x, balloon.toY - target.y));
    state.score += points;
    state.streak += 1;
    rainbow = state.streak % RAINBOW_STREAK === 0;
    state.lastHit = { x: balloon.toX, y: balloon.toY, points, age: 0 };
    target.phase = 'wobbling';
    target.wobble = 0;
  } else {
    state.streak = 0;
  }
  const splat = createSplat(balloon.toX, balloon.toY, balloon.color, rainbow, random);
  state.splats.push(splat);
  addParticles(state.particles, balloon.toX, balloon.toY, splat.colors, rainbow ? 30 : 16, random);
}

function moveTarget(target: Target, dt: number): void {
  if (target.phase === 'sliding') {
    target.x += target.speed * dt;
    if (target.x > WIDTH + target.radius) target.x = -target.radius;
    if (target.x < -target.radius) target.x = WIDTH + target.radius;
  } else if (target.phase === 'wobbling') {
    target.wobble += dt;
    if (target.wobble >= WOBBLE_TIME) {
      target.phase = 'falling';
      target.vy = 0;
    }
  } else {
    target.vy += GRAVITY * dt;
    target.y += target.vy * dt;
    if (target.y > HEIGHT + target.radius) {
      // Put a fresh paper target back at the start of its rail.
      target.phase = 'sliding';
      target.y = target.railY;
      target.vy = 0;
      target.wobble = 0;
      target.x = target.speed > 0 ? -target.radius : WIDTH + target.radius;
    }
  }
}

/** Advances the game by `dt` seconds. */
export function step(
  state: PaintSplashState,
  dt: number,
  random: () => number = Math.random,
): void {
  for (const balloon of state.balloons) balloon.age += dt;
  // Burst each balloon at the moment it lands, earliest first, with the
  // targets where they were then, not where they are at the end of the frame.
  const landing = state.balloons
    .filter((balloon) => balloon.age >= FLIGHT_TIME)
    .sort((a, b) => b.age - a.age);
  state.balloons = state.balloons.filter((balloon) => balloon.age < FLIGHT_TIME);
  let moved = 0;
  for (const balloon of landing) {
    const landedAt = Math.max(dt - (balloon.age - FLIGHT_TIME), moved);
    for (const target of state.targets) moveTarget(target, landedAt - moved);
    moved = landedAt;
    burst(state, balloon, random);
  }
  for (const target of state.targets) moveTarget(target, dt - moved);

  for (const particle of state.particles) {
    particle.age += dt;
    particle.vy += GRAVITY * 0.5 * dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
  }
  state.particles = state.particles.filter((p) => p.age < PARTICLE_LIFE);

  if (state.lastHit) {
    state.lastHit.age += dt;
    if (state.lastHit.age > 0.8) state.lastHit = null;
  }

  if (state.balloonsLeft === 0 && state.balloons.length === 0) state.phase = 'over';
}

/** Paints one splat for good. Called once per splat, onto the offscreen painting. */
function paintSplat(ctx: CanvasRenderingContext2D, splat: Splat) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(PAINTING.x, PAINTING.y, PAINTING.width, PAINTING.height);
  ctx.clip();
  ctx.translate(splat.x, splat.y);
  // A rainbow splat is drawn as shrinking layers, one per colour.
  splat.colors.forEach((color, layer) => {
    const scale = 1 - layer / (splat.colors.length + 1);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const blob of splat.blobs) {
      ctx.moveTo(blob.dx * scale + blob.radius * scale, blob.dy * scale);
      ctx.arc(blob.dx * scale, blob.dy * scale, blob.radius * scale, 0, Math.PI * 2);
    }
    ctx.fill();
    if (layer === 0) {
      for (const drip of splat.drips) {
        ctx.fillRect(drip.dx - drip.width / 2, 0, drip.width, drip.length);
        ctx.beginPath();
        ctx.arc(drip.dx, drip.length, drip.width * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  splat.spray.forEach((dot, i) => {
    ctx.fillStyle = splat.colors[i % splat.colors.length];
    ctx.beginPath();
    ctx.arc(dot.dx, dot.dy, dot.radius, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function drawTarget(ctx: CanvasRenderingContext2D, target: Target) {
  const { colors } = theme;
  ctx.save();
  ctx.translate(target.x, target.y);
  if (target.phase === 'wobbling') {
    ctx.rotate(Math.sin(target.wobble * 40) * 0.35 * (1 - target.wobble / WOBBLE_TIME));
  } else if (target.phase === 'falling') {
    ctx.rotate(target.vy * 0.002);
  }
  const rings = [colors.stripeB, colors.stripeA, colors.stripeB, colors.stripeA];
  rings.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, target.radius * (1 - i / rings.length), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.strokeStyle = colors.background;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, target.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawBalloon(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, 10, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = theme.colors.background;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y + 12);
  ctx.lineTo(x - 3, y + 16);
  ctx.lineTo(x + 3, y + 16);
  ctx.closePath();
  ctx.fill();
}

function draw(
  ctx: CanvasRenderingContext2D,
  state: PaintSplashState,
  painting: HTMLCanvasElement,
  aim: { x: number; y: number },
  nextColor: string,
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

  // The painting so far: a blank canvas with every splat already on it.
  ctx.fillStyle = colors.wood;
  ctx.fillRect(PAINTING.x - 6, PAINTING.y - 6, PAINTING.width + 12, PAINTING.height + 12);
  ctx.drawImage(painting, 0, 0);

  if (state.phase === 'playing') {
    for (const rail of RAILS) {
      ctx.fillStyle = colors.wood;
      ctx.fillRect(PAINTING.x, rail.y + rail.radius + 4, PAINTING.width, 4);
    }
    for (const target of state.targets) drawTarget(ctx, target);
  }

  for (const particle of state.particles) {
    ctx.fillStyle = particle.color;
    ctx.globalAlpha = 1 - particle.age / PARTICLE_LIFE;
    ctx.fillRect(particle.x - 2, particle.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;

  for (const balloon of state.balloons) {
    const { x, y } = balloonPosition(balloon);
    drawBalloon(ctx, x, y, balloon.color);
  }

  if (state.lastHit) {
    ctx.globalAlpha = 1 - state.lastHit.age / 0.8;
    ctx.fillStyle = colors.background;
    ctx.font = canvasFont('body', 'bold');
    ctx.textAlign = 'center';
    ctx.fillText(
      `+${state.lastHit.points}`,
      state.lastHit.x,
      state.lastHit.y - 30 - state.lastHit.age * 40,
    );
    ctx.globalAlpha = 1;
  }

  if (state.phase === 'playing' && state.balloonsLeft > 0) {
    // Crosshair where the next balloon will land.
    ctx.strokeStyle = colors.background;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(aim.x, aim.y, 10, 0, Math.PI * 2);
    ctx.moveTo(aim.x - 16, aim.y);
    ctx.lineTo(aim.x + 16, aim.y);
    ctx.moveTo(aim.x, aim.y - 16);
    ctx.lineTo(aim.x, aim.y + 16);
    ctx.stroke();
    drawBalloon(ctx, THROWER.x, THROWER.y - 6, nextColor);
  }

  ctx.fillStyle = colors.text;
  ctx.font = canvasFont('body', 'bold');
  ctx.textAlign = 'left';
  ctx.fillText(`Score ${state.score}`, 16, HEIGHT - 20);
  ctx.textAlign = 'right';
  ctx.fillText(`Balloons ${state.balloonsLeft}/${BALLOONS_PER_ROUND}`, WIDTH - 16, HEIGHT - 20);
  if (state.streak > 0 && state.phase === 'playing') {
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.accent;
    ctx.fillText(`Streak ${state.streak}`, WIDTH / 2 - 120, HEIGHT - 20);
  }

  if (state.phase === 'over') {
    // Leave the painting on show, with the result in a banner across the top.
    ctx.fillStyle = colors.background;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(0, 0, WIDTH, 96);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.accent;
    ctx.font = canvasFont('title', 'bold');
    ctx.fillText(`Your masterpiece scored ${state.score}`, WIDTH / 2, 48);
    ctx.fillStyle = colors.text;
    ctx.font = canvasFont('body');
    ctx.fillText('Click to play again', WIDTH / 2, 80);
  }
}

export const paintSplash: CarnivalGame = {
  id: 'paint-splash',
  name: 'Paint Splash',
  description:
    'Throw paint balloons at the sliding targets and paint a picture. Small, fast targets and bullseyes score more.',

  start(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;

    // Splats are painted once onto this offscreen canvas, never redrawn every frame.
    const painting = document.createElement('canvas');
    painting.width = WIDTH;
    painting.height = HEIGHT;
    const paintCtx = painting.getContext('2d');
    if (!paintCtx) throw new Error('Canvas 2D is not available');
    let painted = 0;
    const clearPainting = () => {
      paintCtx.clearRect(0, 0, WIDTH, HEIGHT);
      paintCtx.fillStyle = theme.colors.stripeB;
      paintCtx.fillRect(PAINTING.x, PAINTING.y, PAINTING.width, PAINTING.height);
      painted = 0;
    };
    clearPainting();

    let state = createState();
    let scoreRecorded = false;
    let nextColor = randomPaint();
    const aim = { x: WIDTH / 2, y: RAILS[1].y };

    const toCanvas = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * WIDTH,
        y: ((event.clientY - rect.top) / rect.height) * HEIGHT,
      };
    };
    // The crosshair shows where the balloon will really land.
    const aimAt = (event: PointerEvent) => {
      const { x, y } = toCanvas(event);
      Object.assign(aim, clampAim(x, y));
    };
    const onMove = aimAt;
    const onDown = (event: PointerEvent) => {
      aimAt(event);
      if (state.phase === 'over') {
        state = createState();
        scoreRecorded = false;
        clearPainting();
      } else if (throwBalloon(state, aim.x, aim.y, nextColor)) {
        nextColor = randomPaint();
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
      for (; painted < state.splats.length; painted++) paintSplat(paintCtx, state.splats[painted]);
      if (state.phase === 'over' && !scoreRecorded) {
        recordScore(paintSplash.id, state.score);
        scoreRecorded = true;
      }
      draw(ctx, state, painting, aim, nextColor);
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

export default paintSplash;
