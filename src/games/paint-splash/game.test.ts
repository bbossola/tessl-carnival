import { describe, expect, it } from 'vitest';
import {
  BALLOONS_PER_ROUND,
  FLIGHT_TIME,
  MAX_PARTICLES,
  PAINT_COLORS,
  RAINBOW_STREAK,
  THROWER,
  WOBBLE_TIME,
  addParticles,
  balloonPosition,
  basePoints,
  burst,
  clampAim,
  createSplat,
  createState,
  randomPaint,
  scoreForHit,
  step,
  throwBalloon,
  type Balloon,
  type Target,
} from './game';

const target: Target = {
  x: 400,
  y: 220,
  railY: 220,
  radius: 30,
  speed: 120,
  phase: 'sliding',
  wobble: 0,
  vy: 0,
};
const fixed = () => 0.5;

function landedAt(x: number, y: number): Balloon {
  return { fromX: THROWER.x, fromY: THROWER.y, toX: x, toY: y, color: PAINT_COLORS[0], age: 0 };
}

function stateWith(targets: Target[]) {
  const state = createState();
  state.targets = targets.map((t) => ({ ...t }));
  return state;
}

describe('paint splash', () => {
  it('starts with a full bag of balloons, no score and a blank canvas', () => {
    const state = createState();
    expect(state.balloonsLeft).toBe(BALLOONS_PER_ROUND);
    expect(state.score).toBe(0);
    expect(state.splats).toHaveLength(0);
    expect(state.phase).toBe('playing');
  });

  it('uses one balloon per throw and cannot throw once the bag is empty', () => {
    const state = createState();
    expect(throwBalloon(state, 400, 100)).toBe(true);
    expect(state.balloonsLeft).toBe(BALLOONS_PER_ROUND - 1);
    state.balloonsLeft = 0;
    expect(throwBalloon(state, 400, 100)).toBe(false);
    expect(state.balloons).toHaveLength(1);
  });

  it('fills every balloon with a theme paint colour', () => {
    expect(PAINT_COLORS).toContain(randomPaint(() => 0));
    expect(PAINT_COLORS).toContain(randomPaint(() => 0.999));
    const state = createState();
    throwBalloon(state, 400, 100);
    expect(PAINT_COLORS).toContain(state.balloons[0].color);
  });

  it('flies a balloon in an arc from the thrower to the aim point', () => {
    const balloon = landedAt(200, 100);
    expect(balloonPosition(balloon)).toEqual({ x: THROWER.x, y: THROWER.y });
    balloon.age = FLIGHT_TIME / 2;
    const middle = balloonPosition(balloon);
    expect(middle.x).toBeCloseTo((THROWER.x + 200) / 2);
    // Higher than the straight line between the two ends.
    expect(middle.y).toBeLessThan((THROWER.y + 100) / 2);
    balloon.age = FLIGHT_TIME;
    const end = balloonPosition(balloon);
    expect(end.x).toBeCloseTo(200);
    expect(end.y).toBeCloseTo(100);
  });

  it('lands the balloon where the crosshair shows, above the thrower', () => {
    const state = createState();
    throwBalloon(state, 400, THROWER.y + 20);
    const aim = clampAim(400, THROWER.y + 20);
    expect(aim.y).toBeLessThan(THROWER.y);
    expect(state.balloons[0]).toMatchObject({ toX: aim.x, toY: aim.y });
    expect(clampAim(-10, -10)).toEqual({ x: 0, y: 0 });
  });

  it('scores a landing against where the targets were when it landed', () => {
    // The top rail's first target is at x=290 when a balloon thrown now lands,
    // but has slid out of reach by the end of a frame that runs past landing.
    const state = createState();
    const top = state.targets[0];
    const landingX = top.x + top.speed * FLIGHT_TIME;
    throwBalloon(state, landingX - 18, top.y);
    step(state, FLIGHT_TIME - 0.01, fixed);
    step(state, 0.05, fixed);
    expect(state.streak).toBe(1);
    expect(state.score).toBe(basePoints(top));
  });

  it('scores more near the centre of a target', () => {
    const base = basePoints(target);
    expect(scoreForHit(target, 0)).toBe(base * 3);
    expect(scoreForHit(target, 15)).toBe(base * 2);
    expect(scoreForHit(target, 29)).toBe(base);
    expect(scoreForHit(target, 31)).toBe(0);
  });

  it('scores small, fast targets more than large, slow ones', () => {
    const small = { ...target, radius: 20, speed: 180 };
    const large = { ...target, radius: 36, speed: 60 };
    expect(basePoints(small)).toBe(50);
    expect(basePoints(large)).toBe(10);
    expect(basePoints({ ...target, radius: 28, speed: -120 })).toBe(30);
  });

  it('bursts a balloon when it lands, scoring a hit and leaving a splat', () => {
    const state = stateWith([target]);
    state.balloons = [{ ...landedAt(target.x, target.y), age: FLIGHT_TIME }];
    state.balloonsLeft = 1;
    step(state, 0, fixed);
    expect(state.balloons).toHaveLength(0);
    expect(state.score).toBe(scoreForHit(target, 0));
    expect(state.splats).toHaveLength(1);
    expect(state.splats[0]).toMatchObject({ x: target.x, y: target.y, colors: [PAINT_COLORS[0]] });
  });

  it('keeps every splat on the canvas for the whole round, hit or miss', () => {
    const state = stateWith([target]);
    burst(state, landedAt(target.x, target.y), fixed);
    burst(state, landedAt(50, 400), fixed);
    for (let i = 0; i < 100; i++) step(state, 0.05, fixed);
    expect(state.splats).toHaveLength(2);
  });

  it('wobbles a hit target, then drops it off its rail and puts a fresh one back', () => {
    const state = stateWith([target]);
    burst(state, landedAt(target.x, target.y), fixed);
    const hit = state.targets[0];
    expect(hit.phase).toBe('wobbling');
    step(state, WOBBLE_TIME, fixed);
    expect(hit.phase).toBe('falling');
    step(state, 0.1, fixed);
    expect(hit.y).toBeGreaterThan(target.y);
    for (let i = 0; i < 40 && hit.phase === 'falling'; i++) step(state, 0.05, fixed);
    expect(hit.phase).toBe('sliding');
    expect(hit.y).toBe(target.railY);
  });

  it('does not score a target that is already wobbling or falling', () => {
    const state = stateWith([{ ...target, phase: 'wobbling' }]);
    burst(state, landedAt(target.x, target.y), fixed);
    expect(state.score).toBe(0);
    expect(state.streak).toBe(0);
  });

  it('makes a rainbow splat on three hits in a row', () => {
    const state = stateWith([target, { ...target, x: 100 }, { ...target, x: 700 }]);
    burst(state, landedAt(400, target.y), fixed);
    burst(state, landedAt(100, target.y), fixed);
    expect(state.splats.map((s) => s.rainbow)).toEqual([false, false]);
    burst(state, landedAt(700, target.y), fixed);
    expect(state.streak).toBe(RAINBOW_STREAK);
    expect(state.splats[2].rainbow).toBe(true);
    expect(state.splats[2].colors).toEqual([...PAINT_COLORS]);
  });

  it('resets the streak on a miss', () => {
    const state = stateWith([target, { ...target, x: 100 }]);
    burst(state, landedAt(400, target.y), fixed);
    burst(state, landedAt(250, 450), fixed);
    burst(state, landedAt(100, target.y), fixed);
    expect(state.streak).toBe(1);
    expect(state.splats.some((s) => s.rainbow)).toBe(false);
  });

  it('builds a splat with drips and spray dots, bigger for a rainbow', () => {
    const plain = createSplat(100, 100, PAINT_COLORS[1], false, fixed);
    const rainbow = createSplat(100, 100, PAINT_COLORS[1], true, fixed);
    expect(plain.drips.length).toBeGreaterThan(0);
    expect(plain.spray.length).toBeGreaterThan(0);
    expect(plain.drips.every((d) => d.length > 0)).toBe(true);
    expect(rainbow.blobs[0].radius).toBeGreaterThan(plain.blobs[0].radius);
  });

  it('caps the number of spray particles', () => {
    const particles: Parameters<typeof addParticles>[0] = [];
    for (let i = 0; i < 20; i++) addParticles(particles, 0, 0, PAINT_COLORS, 30, fixed);
    expect(particles).toHaveLength(MAX_PARTICLES);
  });

  it('ends the round when the last balloon has burst', () => {
    const state = createState();
    state.balloonsLeft = 1;
    throwBalloon(state, 400, 100);
    step(state, FLIGHT_TIME / 2, fixed);
    expect(state.phase).toBe('playing');
    step(state, FLIGHT_TIME, fixed);
    expect(state.phase).toBe('over');
    expect(throwBalloon(state, 400, 100)).toBe(false);
  });
});
