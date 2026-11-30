import { describe, expect, it } from 'vitest';
import {
  FLIGHT_TIME,
  NECK_RADIUS,
  RINGS_PER_ROUND,
  SWAY,
  SWAY_PERIOD,
  THROWER,
  bottleAt,
  createState,
  step,
  swayAt,
  throwRing,
} from './game';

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
