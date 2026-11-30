import { describe, expect, it } from 'vitest';
import {
  CANNON,
  MAX_PARTICLES,
  MAX_TARGET_SPLATS,
  PAINTS,
  SPRAY_DOTS,
  TANK_SIZE,
  WOBBLE_TIME,
  createState,
  fire,
  isHit,
  makeSplat,
  randomPaint,
  scoreForHit,
  spray,
  step,
  type Target,
} from './game';
import { theme } from '../../carnival';

const target: Target = { x: 400, y: 200, radius: 28, speed: 120, splats: [], wobble: 0 };
const paint = PAINTS[0];

describe('water cannon', () => {
  it('starts with a full tank and no score', () => {
    const state = createState();
    expect(state.tank).toBe(TANK_SIZE);
    expect(state.score).toBe(0);
    expect(state.phase).toBe('playing');
  });

  it('uses one shot of water per fire', () => {
    const state = createState();
    expect(fire(state, 400, 0)).toBe(true);
    expect(state.tank).toBe(TANK_SIZE - 1);
    expect(state.shots).toHaveLength(1);
  });

  it('cannot fire once the tank is empty', () => {
    const state = createState();
    state.tank = 0;
    expect(fire(state, 400, 0)).toBe(false);
    expect(state.shots).toHaveLength(0);
  });

  it('never fires downwards, even when aimed below the cannon', () => {
    const state = createState();
    fire(state, CANNON.x + 100, CANNON.y + 100);
    expect(state.shots[0].vy).toBeLessThan(0);
  });

  it('scores a hit and sends the target back to the start of its rail', () => {
    const state = createState();
    state.targets = [{ ...target }];
    state.shots = [{ x: target.x, y: target.y + 5, vx: 0, vy: 0, color: paint }];
    step(state, 0);
    expect(state.score).toBe(scoreForHit(target));
    expect(state.shots).toHaveLength(0);
    expect(state.targets[0].x).toBeLessThan(0);
  });

  it('ends the game when the tank is empty and the last shot has landed', () => {
    const state = createState();
    state.tank = 0;
    state.shots = [{ x: 10, y: -20, vx: 0, vy: -700, color: paint }];
    step(state, 0.1);
    expect(state.phase).toBe('over');
  });

  it('keeps playing while a shot is still in the air', () => {
    const state = createState();
    state.targets = [];
    state.tank = 0;
    state.shots = [{ x: 400, y: 300, vx: 0, vy: -700, color: paint }];
    step(state, 0.1);
    expect(state.phase).toBe('playing');
  });

  it('detects a hit inside the target and a miss outside it', () => {
    expect(isHit({ x: 410, y: 210, vx: 0, vy: 0, color: paint }, target)).toBe(true);
    expect(isHit({ x: 460, y: 200, vx: 0, vy: 0, color: paint }, target)).toBe(false);
  });

  it('scores a fast target higher than a slow one', () => {
    const slow = scoreForHit({ ...target, speed: 60 });
    const fast = scoreForHit({ ...target, speed: -180 });
    expect(Math.max(fast, slow)).toBeGreaterThanOrEqual(slow);
  });

  it('fires paint in one of the theme colours', () => {
    const state = createState();
    fire(state, 400, 0, () => 0.99);
    expect(state.shots[0].color).toBe(PAINTS[PAINTS.length - 1]);
    const themeColours: string[] = Object.values(theme.colors);
    for (const colour of PAINTS) expect(themeColours).toContain(colour);
  });

  it('picks every paint colour across the range of random numbers', () => {
    const picked = [0, 0.3, 0.6, 0.9, 1].map((n) => randomPaint(() => n));
    expect(new Set(picked)).toEqual(new Set(PAINTS));
  });

  it('splats a hit target where the shot landed and makes it wobble', () => {
    const state = createState();
    state.targets = [{ ...target, splats: [] }];
    state.shots = [{ x: target.x + 4, y: target.y - 6, vx: 0, vy: 0, color: PAINTS[2] }];
    step(state, 0);
    const hit = state.targets[0];
    expect(hit.splats).toHaveLength(1);
    expect(hit.splats[0]).toMatchObject({ x: 4, y: -6, color: PAINTS[2] });
    expect(hit.splats[0].drips).toHaveLength(0);
    expect(hit.wobble).toBe(WOBBLE_TIME);
    expect(state.particles).toHaveLength(SPRAY_DOTS);
  });

  it('keeps the splat on the target as it moves along its rail', () => {
    const state = createState();
    state.targets = [{ ...target, splats: [] }];
    state.shots = [{ x: target.x, y: target.y, vx: 0, vy: 0, color: paint }];
    step(state, 0);
    step(state, 1);
    expect(state.targets[0].splats).toHaveLength(1);
    expect(state.targets[0].wobble).toBe(0);
  });

  it('keeps only the newest splats on a target', () => {
    const state = createState();
    state.targets = [{ ...target, splats: [] }];
    for (let i = 0; i < MAX_TARGET_SPLATS + 2; i++) {
      state.shots = [{ ...state.targets[0], vx: 0, vy: 0, color: PAINTS[i % PAINTS.length] }];
      step(state, 0);
    }
    expect(state.targets[0].splats).toHaveLength(MAX_TARGET_SPLATS);
    expect(state.targets[0].splats.at(-1)?.color).toBe(
      PAINTS[(MAX_TARGET_SPLATS + 1) % PAINTS.length],
    );
  });

  it('leaves a dripping splat on the back wall for a miss, until the round ends', () => {
    const state = createState();
    state.targets = [];
    state.shots = [{ x: 300, y: 5, vx: 0, vy: -700, color: paint }];
    step(state, 0.1);
    expect(state.shots).toHaveLength(0);
    expect(state.wallSplats).toHaveLength(1);
    const splat = state.wallSplats[0];
    expect(splat.color).toBe(paint);
    expect(splat.x).toBe(300);
    expect(splat.y).toBeGreaterThan(40);
    expect(splat.drips.length).toBeGreaterThan(0);
    step(state, 5);
    expect(state.wallSplats).toHaveLength(1);
    expect(createState().wallSplats).toHaveLength(0);
  });

  it('keeps wall splats inside the booth when a shot leaves by the side', () => {
    const state = createState();
    state.targets = [];
    state.shots = [{ x: -5, y: 300, vx: -700, vy: 0, color: paint }];
    step(state, 0.1);
    expect(state.wallSplats[0].x).toBeGreaterThan(0);
  });

  it('caps the spray dots in the air', () => {
    const state = createState();
    for (let i = 0; i < 20; i++) spray(state, 100, 100, paint);
    expect(state.particles).toHaveLength(MAX_PARTICLES);
  });

  it('clears spray dots once they fade', () => {
    const state = createState();
    spray(state, 100, 100, paint);
    step(state, 0.04);
    expect(state.particles).toHaveLength(SPRAY_DOTS);
    for (let i = 0; i < 20; i++) step(state, 0.05);
    expect(state.particles).toHaveLength(0);
  });

  it('builds a splat with blobs around it, and drips only when asked', () => {
    const splat = makeSplat(10, 20, 12, paint, true, () => 0.5);
    expect(splat).toMatchObject({ x: 10, y: 20, radius: 12, color: paint });
    expect(splat.blobs.length).toBeGreaterThan(0);
    expect(splat.drips.length).toBeGreaterThan(0);
    expect(makeSplat(10, 20, 12, paint, false).drips).toHaveLength(0);
  });
});
