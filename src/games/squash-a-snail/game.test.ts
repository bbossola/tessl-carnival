import { describe, expect, it } from 'vitest';
import {
  CAKE_X,
  COMBO_SIZE,
  COMBO_WINDOW,
  GOLDEN_CHANCE,
  GOLDEN_POINTS,
  HIT_RADIUS,
  LADYBUG_CHANCE,
  LADYBUG_PENALTY,
  LANES,
  MAX_ESCAPES,
  MAX_PARTICLES,
  MAX_SHELLS,
  ROUND_TIME,
  SHELL_LIFE,
  START_X,
  addParticles,
  baseSpeedAt,
  createState,
  creatureAt,
  makeSplat,
  pickKind,
  pointsFor,
  popShell,
  spawnCreature,
  spawnInterval,
  step,
  stomp,
  type Creature,
  type Particle,
} from './game';
import { theme } from '../../carnival';

const half = () => 0.5;

function creature(overrides: Partial<Creature> = {}): Creature {
  return {
    kind: 'snail',
    x: 300,
    y: LANES[1],
    speed: 60,
    color: theme.paints[0],
    trailX: 300,
    ...overrides,
  };
}

/** A state that never spawns anything, so a test sees only what it puts in. */
function quietState() {
  const state = createState();
  state.nextSpawn = Infinity;
  return state;
}

describe('squash-a-snail', () => {
  it('starts a round with no score, no snails and the cake whole', () => {
    const state = createState();
    expect(state.score).toBe(0);
    expect(state.creatures).toHaveLength(0);
    expect(state.escaped).toBe(0);
    expect(state.phase).toBe('playing');
  });

  it('scores faster snails more than slow ones', () => {
    expect(pointsFor(creature({ speed: 45 }))).toBe(20);
    expect(pointsFor(creature({ speed: 100 }))).toBe(40);
    expect(pointsFor(creature({ speed: 100 }))).toBeGreaterThan(pointsFor(creature({ speed: 45 })));
  });

  it('gives a golden snail a big bonus and takes points for a ladybug', () => {
    expect(pointsFor(creature({ kind: 'golden', speed: 200 }))).toBe(GOLDEN_POINTS);
    expect(pointsFor(creature({ kind: 'ladybug' }))).toBe(-LADYBUG_PENALTY);
  });

  it('picks mostly snails, now and then a golden one, sometimes a ladybug', () => {
    expect(pickKind(() => 0)).toBe('golden');
    expect(pickKind(() => GOLDEN_CHANCE)).toBe('ladybug');
    expect(pickKind(() => GOLDEN_CHANCE + LADYBUG_CHANCE)).toBe('snail');
    expect(pickKind(() => 0.99)).toBe('snail');
  });

  it('spawns creatures off the left, in a lane, with theme colours', () => {
    const state = createState();
    const snail = spawnCreature(state, () => 0.9);
    expect(snail.x).toBe(START_X);
    expect(LANES).toContain(snail.y);
    expect(theme.paints).toContain(snail.color);
    expect(spawnCreature(state, () => 0).color).toBe(theme.colors.accent);
  });

  it('gets faster and busier as the round goes on', () => {
    expect(baseSpeedAt(ROUND_TIME)).toBeGreaterThan(baseSpeedAt(0));
    expect(spawnInterval(ROUND_TIME)).toBeLessThan(spawnInterval(0));
  });

  it('finds the closest creature under the boot, and none out of reach', () => {
    const near = creature({ x: 300 });
    const far = creature({ x: 320 });
    expect(creatureAt([far, near], 302, LANES[1])).toBe(near);
    expect(creatureAt([near], 300 + HIT_RADIUS + 1, LANES[1])).toBeUndefined();
  });

  it('squashes a snail: scores, splats and pops its shell off', () => {
    const state = quietState();
    const snail = creature({ speed: 60 });
    state.creatures = [snail];
    expect(stomp(state, snail.x, snail.y, half)).toBe('squash');
    expect(state.score).toBe(pointsFor(snail));
    expect(state.creatures).toHaveLength(0);
    expect(state.marks.some((m) => m.kind === 'splat' && m.color === snail.color)).toBe(true);
    expect(state.shells).toHaveLength(1);
    expect(state.particles.some((p) => p.kind === 'spray')).toBe(true);
  });

  it('takes points for a ladybug, but never below zero', () => {
    const state = quietState();
    state.score = 40;
    state.creatures = [creature({ kind: 'ladybug' })];
    expect(stomp(state, 300, LANES[1], half)).toBe('ladybug');
    expect(state.score).toBe(40 - LADYBUG_PENALTY);
    expect(state.shells).toHaveLength(0);

    state.creatures = [creature({ kind: 'ladybug' })];
    stomp(state, 300, LANES[1], half);
    expect(state.score).toBe(0);
  });

  it('leaves a boot print and a puff of dust on a miss', () => {
    const state = quietState();
    expect(stomp(state, 100, 100, half)).toBe('miss');
    expect(state.marks).toEqual([{ kind: 'print', x: 100, y: 100 }]);
    expect(state.particles.every((p) => p.kind === 'dust')).toBe(true);
    expect(state.particles.length).toBeGreaterThan(0);
  });

  it('stomps with a boot and a screen shake', () => {
    const state = quietState();
    stomp(state, 100, 100, half);
    expect(state.boot).not.toBeNull();
    expect(state.shake).toBeGreaterThan(0);
  });

  it('gives confetti and a bigger splat for a combo of quick squashes', () => {
    const state = quietState();
    for (let i = 0; i < COMBO_SIZE; i++) {
      state.creatures = [creature()];
      stomp(state, 300, LANES[1], half);
      step(state, 0.2, half);
    }
    expect(state.combo).toBe(COMBO_SIZE);
    const radii = state.marks.flatMap((m) => (m.kind === 'splat' ? [m.radius] : []));
    expect(radii[COMBO_SIZE - 1]).toBeGreaterThan(radii[0]);
    expect(state.particles.some((p) => p.kind === 'confetti')).toBe(true);
  });

  it('starts the combo over after a pause', () => {
    const state = quietState();
    state.creatures = [creature()];
    stomp(state, 300, LANES[1], half);
    step(state, 2, half);
    state.creatures = [creature({ x: 300 })];
    stomp(state, 300, LANES[1], half);
    expect(state.combo).toBe(1);
  });

  it('ends the combo, and its indicator, once the window has passed', () => {
    const state = quietState();
    for (let i = 0; i < COMBO_SIZE; i++) {
      state.creatures = [creature()];
      stomp(state, 300, LANES[1], half);
      step(state, 0.2, half);
    }
    expect(state.combo).toBe(COMBO_SIZE);
    step(state, COMBO_WINDOW, half);
    expect(state.combo).toBe(0);
  });

  it('moves snails right and leaves a paint trail that stays', () => {
    const state = quietState();
    state.creatures = [creature({ x: 100, trailX: 100, speed: 100 })];
    step(state, 0.5, half);
    expect(state.creatures[0].x).toBeCloseTo(150);
    const trail = state.marks.filter((m) => m.kind === 'trail');
    expect(trail.length).toBeGreaterThan(5);
    expect(trail.every((m) => m.color === theme.paints[0])).toBe(true);
    stomp(state, 150, LANES[1], half);
    step(state, 1, half);
    expect(state.marks.filter((m) => m.kind === 'trail')).toHaveLength(trail.length);
  });

  it('leaves no trail behind a ladybug', () => {
    const state = quietState();
    state.creatures = [creature({ kind: 'ladybug', x: 100, trailX: 100 })];
    step(state, 0.5, half);
    expect(state.marks).toHaveLength(0);
  });

  it('counts snails that reach the cake, but not ladybugs', () => {
    const state = quietState();
    state.creatures = [creature({ x: CAKE_X - 1 }), creature({ kind: 'ladybug', x: CAKE_X - 1 })];
    step(state, 0.1, half);
    expect(state.escaped).toBe(1);
    expect(state.creatures).toHaveLength(0);
    expect(state.phase).toBe('playing');
  });

  it('ends the round when 3 snails reach the cake', () => {
    const state = quietState();
    state.creatures = Array.from({ length: MAX_ESCAPES }, () => creature({ x: CAKE_X - 1 }));
    step(state, 0.1, half);
    expect(state.phase).toBe('over');
    expect(stomp(state, 300, LANES[1], half)).toBeNull();
  });

  it('ends the round after 45 seconds', () => {
    const state = createState();
    // Keep the snails away from the cake, so only the clock can end it.
    for (let t = 0; t < ROUND_TIME - 0.5; t += 0.05) {
      step(state, 0.05, half);
      state.creatures = [];
    }
    expect(state.phase).toBe('playing');
    for (let t = 0; t < 1; t += 0.05) step(state, 0.05, half);
    expect(state.phase).toBe('over');
    expect(state.time).toBe(ROUND_TIME);
  });

  it('spawns creatures over time', () => {
    const state = createState();
    step(state, 1, half);
    expect(state.creatures.length).toBeGreaterThan(0);
  });

  it('lands a popped shell flat, then clears it', () => {
    const state = quietState();
    popShell(state, creature(), half);
    for (let i = 0; i < 100 && state.shells[0].landedAge === null; i++) step(state, 0.05, half);
    expect(state.shells[0].landedAge).not.toBeNull();
    expect(state.shells[0].y).toBe(state.shells[0].groundY);
    step(state, SHELL_LIFE, half);
    expect(state.shells).toHaveLength(0);
  });

  it('caps the shells and the particles', () => {
    const state = quietState();
    for (let i = 0; i < MAX_SHELLS + 4; i++) popShell(state, creature(), half);
    expect(state.shells).toHaveLength(MAX_SHELLS);
    const dot: Particle = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      age: 0,
      life: 1,
      size: 2,
      color: theme.paints[0],
      kind: 'spray',
    };
    addParticles(
      state,
      Array.from({ length: MAX_PARTICLES + 20 }, () => ({ ...dot })),
    );
    expect(state.particles).toHaveLength(MAX_PARTICLES);
  });

  it('builds splats with spray dots, bigger for a combo', () => {
    const small = makeSplat(0, 0, theme.paints[1], false, half);
    const big = makeSplat(0, 0, theme.paints[1], true, half);
    expect(small.spray.length).toBeGreaterThan(0);
    expect(big.radius).toBeGreaterThan(small.radius);
    expect(big.spray.length).toBeGreaterThan(small.spray.length);
  });
});
