import { describe, expect, it } from 'vitest';
import {
  DRIP_INTERVAL,
  DRIP_LIFE,
  FLIGHT_TIME,
  MAX_DRIPS,
  NECK_RADIUS,
  PAINTS,
  RINGS_PER_ROUND,
  SPLAT_RADIUS,
  SPRAY_DOTS,
  SWAY,
  SWAY_PERIOD,
  THROWER,
  addDrip,
  bottleAt,
  createState,
  makeSplat,
  pickPaint,
  step,
  swayAt,
  throwRing,
} from './game';
import { theme } from '../../carnival';

describe('ring toss', () => {
  it('starts with a full set of rings, a grid of bottles and no score', () => {
    const state = createState();
    expect(state.ringsLeft).toBe(RINGS_PER_ROUND);
    expect(state.score).toBe(0);
    expect(state.phase).toBe('playing');
    expect(state.bottles).toHaveLength(15);
  });

  it('uses one ring per throw', () => {
    const state = createState();
    expect(throwRing(state, 400, 200)).toBe(true);
    expect(state.ringsLeft).toBe(RINGS_PER_ROUND - 1);
    expect(state.rings).toHaveLength(1);
  });

  it('cannot throw once the rings run out', () => {
    const state = createState();
    state.ringsLeft = 0;
    expect(throwRing(state, 400, 200)).toBe(false);
    expect(state.rings).toHaveLength(0);
  });

  it('never throws backwards, even when aimed below the thrower', () => {
    const state = createState();
    throwRing(state, THROWER.x, THROWER.y + 50);
    expect(state.rings[0].toY).toBeLessThan(THROWER.y);
  });

  it('pushes the ring off line by the sway of the hand', () => {
    const state = createState();
    state.time = SWAY_PERIOD / 4;
    throwRing(state, 400, 200);
    expect(state.rings[0].toX).toBeCloseTo(400 + SWAY);
  });

  it('scores a ring that lands on a bottle neck', () => {
    const state = createState();
    const bottle = state.bottles[0];
    throwRing(state, bottle.x, bottle.y);
    step(state, FLIGHT_TIME);
    expect(state.score).toBe(bottle.points);
    expect(bottle.rings).toBe(1);
    expect(state.rings).toHaveLength(0);
  });

  it('scores nothing until the ring lands', () => {
    const state = createState();
    const bottle = state.bottles[0];
    throwRing(state, bottle.x, bottle.y);
    step(state, FLIGHT_TIME / 2);
    expect(state.score).toBe(0);
    expect(state.rings).toHaveLength(1);
  });

  it('counts a ring that lands between bottles as a miss', () => {
    const state = createState();
    throwRing(state, 20, 450);
    step(state, FLIGHT_TIME);
    expect(state.score).toBe(0);
    expect(state.misses).toEqual([{ x: 20, y: 450 }]);
  });

  it('scores bottles further back higher', () => {
    const state = createState();
    const back = state.bottles.reduce((a, b) => (b.y < a.y ? b : a));
    const front = state.bottles.reduce((a, b) => (b.y > a.y ? b : a));
    expect(back.points).toBeGreaterThan(front.points);
  });

  it('finds the bottle under a landing point, within the neck radius', () => {
    const { bottles } = createState();
    const bottle = bottles[4];
    expect(bottleAt(bottles, bottle.x + NECK_RADIUS - 1, bottle.y)).toBe(bottle);
    expect(bottleAt(bottles, bottle.x + NECK_RADIUS + 1, bottle.y)).toBeUndefined();
  });

  it('ends the round when the rings run out and the last ring has landed', () => {
    const state = createState();
    state.ringsLeft = 1;
    throwRing(state, 20, 450);
    step(state, FLIGHT_TIME / 2);
    expect(state.phase).toBe('playing');
    step(state, FLIGHT_TIME / 2);
    expect(state.phase).toBe('over');
  });

  it('sways no further than the sway allows', () => {
    for (let t = 0; t < SWAY_PERIOD; t += 0.05) {
      expect(Math.abs(swayAt(t))).toBeLessThanOrEqual(SWAY);
    }
  });
});

describe('ring toss paint', () => {
  it('only uses paint from the theme', () => {
    const themeColors: string[] = Object.values(theme.colors);
    for (const paint of PAINTS) expect(themeColors).toContain(paint);
  });

  it('dips each ring in a paint from the list', () => {
    expect(pickPaint(() => 0)).toBe(PAINTS[0]);
    expect(pickPaint(() => 0.9999)).toBe(PAINTS[PAINTS.length - 1]);
    const state = createState();
    throwRing(state, 400, 200, () => 0.5);
    expect(PAINTS).toContain(state.rings[0].paint);
  });

  it("splats a ringer over its bottle in the ring's paint", () => {
    const state = createState();
    const bottle = state.bottles[0];
    throwRing(state, bottle.x, bottle.y, () => 0);
    step(state, FLIGHT_TIME);
    expect(state.splats).toHaveLength(1);
    expect(state.splats[0]).toMatchObject({ kind: 'ringer', color: PAINTS[0] });
    expect(bottle.paints).toEqual([PAINTS[0]]);
    expect(state.splats[0].dots).toHaveLength(SPRAY_DOTS.ringer);
  });

  it('leaves a splat on the floor where a ring misses', () => {
    const state = createState();
    throwRing(state, 20, 450, () => 0);
    step(state, FLIGHT_TIME);
    expect(state.splats).toHaveLength(1);
    expect(state.splats[0]).toMatchObject({ kind: 'miss', color: PAINTS[0] });
    expect(state.splats[0].blobs[0]).toMatchObject({ x: 20, y: 450 });
  });

  it('keeps every splat until the round ends, and starts the next round clean', () => {
    const state = createState();
    for (let i = 0; i < RINGS_PER_ROUND; i++) {
      throwRing(state, 20 + i * 10, 450);
      step(state, FLIGHT_TIME);
    }
    expect(state.phase).toBe('over');
    expect(state.splats).toHaveLength(RINGS_PER_ROUND);
    expect(createState().splats).toEqual([]);
  });

  it("keeps a splat's blobs within its radius and its spray just outside", () => {
    for (const kind of ['ringer', 'miss'] as const) {
      const radius = SPLAT_RADIUS[kind];
      for (const value of [0, 0.5, 0.9999]) {
        const splat = makeSplat(kind, 100, 100, PAINTS[0], () => value);
        for (const blob of splat.blobs) {
          expect(Math.hypot(blob.x - 100, blob.y - 100) + blob.r).toBeLessThanOrEqual(
            radius + 1e-9,
          );
        }
        for (const dot of splat.dots) {
          expect(Math.hypot(dot.x - 100, dot.y - 100)).toBeGreaterThan(radius);
        }
      }
    }
  });

  it('drips while a ring flies, and the drips fade away', () => {
    const state = createState();
    throwRing(state, 400, 200);
    step(state, DRIP_INTERVAL);
    expect(state.drips).toHaveLength(1);
    expect(state.drips[0].color).toBe(state.rings[0].paint);
    step(state, FLIGHT_TIME);
    step(state, DRIP_LIFE);
    expect(state.drips).toHaveLength(0);
  });

  it('never keeps more than the drip cap', () => {
    const state = createState();
    for (let i = 0; i < MAX_DRIPS + 10; i++) {
      addDrip(state, { x: i, y: 0, color: PAINTS[0], life: DRIP_LIFE });
    }
    expect(state.drips).toHaveLength(MAX_DRIPS);
    expect(state.drips[0].x).toBe(10);
  });

  it('scores the same with paint as without', () => {
    const state = createState();
    const bottle = state.bottles[0];
    throwRing(state, bottle.x, bottle.y);
    throwRing(state, 20, 450);
    step(state, FLIGHT_TIME);
    expect(state.score).toBe(bottle.points);
    expect(state.misses).toEqual([{ x: 20, y: 450 }]);
  });
});
