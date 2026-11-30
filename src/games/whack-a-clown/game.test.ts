import { describe, expect, it } from 'vitest';
import {
  CLOWN_RADIUS,
  COMBO_SIZE,
  COMBO_WINDOW,
  FAST_HIT_POINTS,
  FAST_HIT_TIME,
  FLASH_TIME,
  HIT_POINTS,
  HOLE_COUNT,
  MAX_PARTICLES,
  MAX_SPLATS,
  ROUND_TIME,
  SHAKE_TIME,
  SPLAT_LIFE,
  type WhackAClownState,
  addParticles,
  addSplat,
  clownAt,
  createState,
  faceY,
  popInterval,
  splatBurst,
  step,
  stepParticles,
  stepSplats,
  swing,
  upTimeAt,
} from './game';

const first = () => 0;

/** Puts a clown up in a hole and returns the point that hits it. */
function popClown(state: WhackAClownState, index = 0, age = 0) {
  const hole = state.holes[index];
  hole.clown = { age, upFor: 1, hitAge: null };
  return { x: hole.x, y: faceY(hole, hole.clown) };
}

describe('whack-a-clown', () => {
  it('starts with a row of empty holes, no score and a full clock', () => {
    const state = createState();
    expect(state.holes).toHaveLength(HOLE_COUNT);
    expect(state.holes.every((h) => h.clown === null)).toBe(true);
    expect(state.score).toBe(0);
    expect(state.time).toBe(0);
    expect(state.phase).toBe('playing');
  });

  it('pops a clown up in an empty hole', () => {
    const state = createState();
    step(state, state.nextPop, first);
    expect(state.holes[0].clown).not.toBeNull();
  });

  it('ducks a clown back down after its time is up', () => {
    const state = createState();
    state.nextPop = 100;
    state.holes[2].clown = { age: 0, upFor: 0.5, hitAge: null };
    step(state, 0.6);
    expect(state.holes[2].clown).toBeNull();
  });

  it('pops clowns up faster and for less time as the round goes on', () => {
    expect(popInterval(ROUND_TIME)).toBeLessThan(popInterval(0));
    expect(upTimeAt(ROUND_TIME)).toBeLessThan(upTimeAt(0));
  });

  it('scores more for a fast hit than a slow one', () => {
    const fast = createState();
    const at = popClown(fast, 0, FAST_HIT_TIME / 2);
    expect(swing(fast, at.x, at.y, first)).toBe('hit');
    expect(fast.score).toBe(FAST_HIT_POINTS);

    const slow = createState();
    const there = popClown(slow, 0, FAST_HIT_TIME + 0.1);
    swing(slow, there.x, there.y, first);
    expect(slow.score).toBe(HIT_POINTS);
  });

  it('splats, flashes and shakes on a hit, then the clown ducks', () => {
    const state = createState();
    state.nextPop = 100;
    const at = popClown(state);
    swing(state, at.x, at.y, first);
    expect(state.holes[0].clown?.hitAge).toBe(0);
    expect(state.shake).toBe(SHAKE_TIME);
    expect(state.splats).toHaveLength(1);
    expect(state.particles.every((p) => p.kind === 'blob')).toBe(true);
    expect(state.particles.length).toBeGreaterThan(0);

    step(state, FLASH_TIME);
    expect(state.holes[0].clown).toBeNull();
  });

  it('cannot hit the same clown twice', () => {
    const state = createState();
    const at = popClown(state);
    swing(state, at.x, at.y, first);
    expect(swing(state, at.x, at.y, first)).toBe('miss');
    expect(state.score).toBe(FAST_HIT_POINTS);
  });

  it('puffs dust on a miss and scores nothing', () => {
    const state = createState();
    expect(swing(state, 400, 50, first)).toBe('miss');
    expect(state.score).toBe(0);
    expect(state.shake).toBe(0);
    expect(state.splats).toHaveLength(0);
    expect(state.particles.length).toBeGreaterThan(0);
    expect(state.particles.every((p) => p.kind === 'dust')).toBe(true);
  });

  it('gives confetti and a bigger splat for a combo of quick hits', () => {
    const state = createState();
    state.nextPop = 100;
    for (let i = 0; i < COMBO_SIZE; i++) {
      const at = popClown(state, i);
      swing(state, at.x, at.y, first);
      step(state, COMBO_WINDOW / 2, first);
    }
    expect(state.combo).toBe(COMBO_SIZE);
    expect(state.particles.some((p) => p.kind === 'confetti')).toBe(true);
    const [small, , big] = state.splats;
    expect(big.radius).toBeGreaterThan(small.radius);
  });

  it('starts the combo again after a slow gap', () => {
    const state = createState();
    state.nextPop = 100;
    let at = popClown(state, 0);
    swing(state, at.x, at.y, first);
    step(state, COMBO_WINDOW + 0.1, first);
    at = popClown(state, 1);
    swing(state, at.x, at.y, first);
    expect(state.combo).toBe(1);
  });

  it('starts the combo again after a miss', () => {
    const state = createState();
    state.nextPop = 100;
    let at = popClown(state, 0);
    swing(state, at.x, at.y, first);
    expect(swing(state, 400, 50, first)).toBe('miss');
    for (let i = 1; i < COMBO_SIZE; i++) {
      at = popClown(state, i);
      swing(state, at.x, at.y, first);
    }
    expect(state.combo).toBe(COMBO_SIZE - 1);
    expect(state.particles.some((p) => p.kind === 'confetti')).toBe(false);
  });

  it('hits the face where it is as it rises and ducks', () => {
    const state = createState();
    const hole = state.holes[0];
    // Just popped up: the face is still low, half hidden by the rim.
    hole.clown = { age: 0.03, upFor: 1, hitAge: null };
    const rising = faceY(hole, hole.clown);
    expect(rising).toBeGreaterThan(hole.y - CLOWN_RADIUS);
    expect(clownAt(state, hole.x + 35, rising)).toBe(hole);
    // Below the rim nothing shows, so nothing can be hit.
    expect(clownAt(state, hole.x, hole.y + 5)).toBeUndefined();
    // Where the face will be once fully up is empty air for now.
    expect(clownAt(state, hole.x, hole.y - CLOWN_RADIUS * 1.9)).toBeUndefined();

    // Ducking: the face sinks again.
    hole.clown = { age: 0.97, upFor: 1, hitAge: null };
    expect(clownAt(state, hole.x + 35, faceY(hole, hole.clown))).toBe(hole);
  });

  it('caps the particles and the splats', () => {
    const state = createState();
    for (let i = 0; i < 40; i++) splatBurst(state, 100, 100, true, first);
    expect(state.particles).toHaveLength(MAX_PARTICLES);
    expect(state.splats).toHaveLength(MAX_SPLATS);

    addParticles(state, []);
    addSplat(state, { x: 0, y: 0, radius: 1, color: 'accent', age: 0 });
    expect(state.splats).toHaveLength(MAX_SPLATS);
    expect(state.splats.at(-1)?.radius).toBe(1);
  });

  it('moves particles, lets blobs fall and drops them once faded', () => {
    const state = createState();
    addParticles(state, [
      { x: 0, y: 0, vx: 100, vy: 0, age: 0, life: 0.5, size: 5, color: 'accent', kind: 'blob' },
    ]);
    stepParticles(state, 0.1);
    expect(state.particles[0].x).toBeCloseTo(10);
    expect(state.particles[0].vy).toBeGreaterThan(0);
    stepParticles(state, 0.5);
    expect(state.particles).toHaveLength(0);
  });

  it('fades splats out after their life', () => {
    const state = createState();
    addSplat(state, { x: 0, y: 0, radius: 10, color: 'water', age: 0 });
    stepSplats(state, SPLAT_LIFE / 2);
    expect(state.splats[0].age).toBeCloseTo(SPLAT_LIFE / 2);
    stepSplats(state, SPLAT_LIFE / 2);
    expect(state.splats).toHaveLength(0);
  });

  it('ends the round when time runs out, and then ignores swings', () => {
    const state = createState();
    popClown(state);
    step(state, ROUND_TIME, first);
    expect(state.phase).toBe('over');
    expect(state.holes.every((h) => h.clown === null)).toBe(true);
    expect(swing(state, 400, 200, first)).toBeNull();
  });
});
