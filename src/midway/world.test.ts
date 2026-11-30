import { describe, expect, it } from 'vitest';
import {
  addSplat,
  BALLOON_FALL,
  BALLOON_HANG,
  BALLOON_SPLAT_CAP,
  BALLOON_SPLASH,
  balloonSplat,
  boothInReach,
  canStand,
  createPaintRain,
  createPaintTrail,
  createVisitors,
  createWalker,
  FOOTPRINT_CAP,
  FOOTPRINT_LIFE,
  footprintOpacity,
  findPath,
  followPath,
  inputDirection,
  isBlocked,
  layoutMidway,
  paintBuckets,
  paintSplats,
  paintStreaks,
  paintUnder,
  PAINTED_STEPS,
  pathToBooth,
  PUDDLE_ACROSS,
  seededRandom,
  SPLAT_ACROSS,
  SPLAT_REACH,
  toScreen,
  toTile,
  updatePaintRain,
  updatePaintTrail,
  updateVisitor,
  walk,
  type Splat,
} from './world';

describe('layoutMidway', () => {
  it('gives every game its own booth, nearest the gate first', () => {
    const map = layoutMidway(['water-cannon', 'ring-toss', 'hook-a-duck']);
    const open = map.booths.filter((b) => b.gameId);
    expect(open.map((b) => b.gameId)).toEqual(['water-cannon', 'ring-toss', 'hook-a-duck']);
    expect(open[0].y).toBeGreaterThan(open[2].y);
  });

  it('fills spare slots with coming-soon booths', () => {
    const map = layoutMidway(['water-cannon']);
    expect(map.booths).toHaveLength(4);
    expect(map.booths.filter((b) => !b.gameId)).toHaveLength(3);
  });

  it('grows the avenue as games are added', () => {
    const ids = Array.from({ length: 9 }, (_, i) => `game-${i}`);
    const small = layoutMidway(ids.slice(0, 1));
    const big = layoutMidway(ids);
    expect(big.booths.filter((b) => b.gameId)).toHaveLength(9);
    expect(big.height).toBeGreaterThan(small.height);
  });

  it('blocks booths and keeps the edge fenced', () => {
    const map = layoutMidway(['water-cannon']);
    const booth = map.booths[0];
    expect(isBlocked(map, booth.x, booth.y)).toBe(true);
    expect(isBlocked(map, 0, 5)).toBe(true);
    expect(isBlocked(map, map.width - 1, 5)).toBe(true);
    expect(isBlocked(map, -1, 0)).toBe(true);
  });

  it('lets the player reach every booth from the gate', () => {
    const ids = Array.from({ length: 7 }, (_, i) => `game-${i}`);
    const map = layoutMidway(ids);
    expect(canStand(map, map.spawn.x, map.spawn.y)).toBe(true);
    for (const booth of map.booths) {
      const path = pathToBooth(map, map.spawn, booth);
      expect(path, `booth ${booth.index}`).toBeDefined();
      expect(boothInReach(map, path!.at(-1)!)).toBe(booth);
    }
  });

  it('never stacks booths and scenery on the same tile, however many games there are', () => {
    for (const count of [0, 1, 4, 9, 15]) {
      const map = layoutMidway(Array.from({ length: count }, (_, i) => `game-${i}`));
      const taken = new Set<string>();
      for (const thing of [...map.booths, ...map.props]) {
        for (let y = thing.y; y < thing.y + thing.h; y++) {
          for (let x = thing.x; x < thing.x + thing.w; x++) {
            expect(taken.has(`${x},${y}`), `${count} games: ${x},${y}`).toBe(false);
            expect(x > 0 && y > 0 && x < map.width - 1 && y < map.height - 1).toBe(true);
            taken.add(`${x},${y}`);
          }
        }
      }
    }
  });

  it('keeps the avenue clear from the gate to the big top', () => {
    const map = layoutMidway(['water-cannon']);
    for (let y = 6; y < map.height - 1; y++) {
      expect(isBlocked(map, map.avenueX, y)).toBe(false);
      expect(isBlocked(map, map.avenueX + 1, y)).toBe(false);
    }
  });

  it('is the same on every visit', () => {
    expect(layoutMidway(['a'])).toEqual(layoutMidway(['a']));
  });
});

describe('isometric projection', () => {
  it('turns tiles into screen pixels and back', () => {
    expect(toScreen(1, 0)).toEqual({ x: 16, y: 8 });
    expect(toScreen(0, 1)).toEqual({ x: -16, y: 8 });
    const back = toTile(toScreen(3.25, 7.5).x, toScreen(3.25, 7.5).y);
    expect(back.x).toBeCloseTo(3.25);
    expect(back.y).toBeCloseTo(7.5);
  });

  it('walks up the screen when up is pressed', () => {
    const up = inputDirection(0, -1);
    const step = toScreen(up.x, up.y);
    expect(step.x).toBeCloseTo(0);
    expect(step.y).toBeLessThan(0);
    expect(Math.hypot(up.x, up.y)).toBeCloseTo(1);
    expect(inputDirection(0, 0)).toEqual({ x: 0, y: 0 });
  });
});

describe('walking', () => {
  it('moves freely across open ground', () => {
    const map = layoutMidway([]);
    const walker = createWalker(map.spawn);
    walk(map, walker, { x: 0, y: -1 }, 0.25);
    expect(walker.y).toBeCloseTo(map.spawn.y - 0.25 * 4.2);
    expect(walker.walking).toBe(true);
    expect(walker.facing).toBe('back');
  });

  it("can't walk through a booth", () => {
    const map = layoutMidway(['water-cannon']);
    const booth = map.booths[0];
    const walker = createWalker({ x: booth.x + 1, y: booth.y + booth.h + 0.5 });
    for (let i = 0; i < 60; i++) walk(map, walker, { x: 0, y: -1 }, 1 / 60);
    expect(walker.y).toBeGreaterThanOrEqual(booth.y + booth.h + 0.3 - 1e-9);
  });

  it('follows a path to the end', () => {
    const map = layoutMidway([]);
    const walker = createWalker(map.spawn);
    walker.path = findPath(map, walker, { x: map.avenueX, y: 5 })!;
    let done = false;
    for (let i = 0; i < 600 && !done; i++) done = followPath(walker, 1 / 30);
    expect(done).toBe(true);
    expect(walker.x).toBe(map.avenueX + 0.5);
    expect(walker.y).toBe(5.5);
  });
});

describe('findPath', () => {
  it('goes round booths rather than through them', () => {
    const map = layoutMidway(['water-cannon']);
    const booth = map.booths[0];
    const path = findPath(
      map,
      { x: booth.x - 0.5, y: booth.y + 1 },
      { x: booth.x + booth.w, y: booth.y + 1 },
    )!;
    expect(path).toBeDefined();
    for (const step of path)
      expect(isBlocked(map, Math.floor(step.x), Math.floor(step.y))).toBe(false);
  });

  it('gives up on tiles nobody can stand on', () => {
    const map = layoutMidway(['water-cannon']);
    const booth = map.booths[0];
    expect(findPath(map, map.spawn, { x: booth.x, y: booth.y })).toBeUndefined();
  });
});

describe('boothInReach', () => {
  it('finds the booth the player is standing at, and nothing out in the open', () => {
    const map = layoutMidway(['water-cannon']);
    const booth = map.booths[0];
    expect(boothInReach(map, { x: booth.x + 1, y: booth.y + booth.h + 0.5 })).toBe(booth);
    expect(boothInReach(map, map.spawn)).toBeUndefined();
  });
});

describe('visitors', () => {
  it('stroll the midway without walking into anything', () => {
    const map = layoutMidway(['water-cannon']);
    const random = seededRandom(1);
    const visitors = createVisitors(map, 5, random);
    for (let i = 0; i < 900; i++) {
      for (const visitor of visitors) updateVisitor(map, visitor, 1 / 30, random);
    }
    for (const visitor of visitors) {
      expect(isBlocked(map, Math.floor(visitor.x), Math.floor(visitor.y))).toBe(false);
      expect(visitor.stride).toBeGreaterThan(0);
    }
  });
});

describe('paintSplats', () => {
  it('puts the same splats in the same places every time', () => {
    const map = layoutMidway(['water-cannon', 'ring-toss']);
    expect(paintSplats(map, 4)).toEqual(paintSplats(map, 4));
    expect(paintSplats(map, 4, 2)).not.toEqual(paintSplats(map, 4, 1));
  });

  it('keeps every splat, droplets and all, inside the hedge and picks one of the paints', () => {
    const map = layoutMidway(['water-cannon']);
    const splats = paintSplats(map, 4);
    expect(splats.length).toBeGreaterThan(0);
    for (const s of splats) {
      const reach = s.size * SPLAT_REACH;
      expect(s.x - reach).toBeGreaterThan(1);
      expect(s.x + reach).toBeLessThan(map.width - 1);
      expect(s.y - reach).toBeGreaterThan(1);
      expect(s.y + reach).toBeLessThan(map.height - 1);
      expect(s.paint).toBeGreaterThanOrEqual(0);
      expect(s.paint).toBeLessThan(4);
    }
  });

  it('splats both the paths and the grass', () => {
    const map = layoutMidway(['water-cannon', 'ring-toss', 'hook-a-duck']);
    const grounds = new Set(
      paintSplats(map, 4).map((s) => map.ground[Math.floor(s.y) * map.width + Math.floor(s.x)]),
    );
    expect(grounds).toEqual(new Set(['grass', 'path']));
  });
});

describe('paint on the ground', () => {
  const map = layoutMidway(['water-cannon', 'ring-toss']);
  const across = (s: Splat) => s.size * 2;

  it('has at least four times as many splats as one for every nine tiles', () => {
    const before = Math.round((map.width * map.height) / 9);
    expect(paintSplats(map, 4).length).toBeGreaterThanOrEqual(4 * before);
  });

  it('makes most splats 0.4 to 1.2 tiles across, plus some puddles 2 to 3 across', () => {
    const splats = paintSplats(map, 4);
    const ordinary = splats.filter(
      (s) => across(s) >= SPLAT_ACROSS.min && across(s) <= SPLAT_ACROSS.max,
    );
    const puddles = splats.filter(
      (s) => across(s) >= PUDDLE_ACROSS.min && across(s) <= PUDDLE_ACROSS.max,
    );
    expect(ordinary.length).toBeGreaterThan(splats.length * 0.9);
    expect(puddles.length).toBeGreaterThanOrEqual(3);
    expect(ordinary.length + puddles.length).toBe(splats.length);
  });

  it('lets splats overlap', () => {
    const splats = paintSplats(map, 4);
    const overlapping = splats.some((a, i) =>
      splats.some((b, j) => i !== j && Math.hypot(a.x - b.x, a.y - b.y) < a.size + b.size),
    );
    expect(overlapping).toBe(true);
  });

  it('runs streaks and skid trails along the paths and keeps them on the path', () => {
    const streaks = paintStreaks(map, 4);
    expect(streaks.some((s) => s.skid)).toBe(true);
    expect(streaks.some((s) => !s.skid)).toBe(true);
    for (const s of streaks) {
      const onOnePath = map.paths.some((p) =>
        [s.from, s.to].every(
          (q) => q.x >= p.x && q.x <= p.x + p.w && q.y >= p.y && q.y <= p.y + p.h,
        ),
      );
      expect(onOnePath).toBe(true);
    }
    expect(paintStreaks(map, 4)).toEqual(streaks);
  });

  it('tips over a few buckets on open tiles, each with a puddle at its open end', () => {
    const buckets = paintBuckets(map, 4);
    expect(buckets.length).toBeGreaterThanOrEqual(3);
    const tiles = new Set(buckets.map((b) => `${Math.floor(b.x)},${Math.floor(b.y)}`));
    expect(tiles.size).toBe(buckets.length);
    for (const b of buckets) {
      expect(isBlocked(map, Math.floor(b.x), Math.floor(b.y))).toBe(false);
      expect(b.puddle.paint).toBe(b.paint);
      const outX = b.puddle.x - b.x;
      const outY = b.puddle.y - b.y;
      expect(outX * Math.cos(b.angle) + outY * Math.sin(b.angle)).toBeGreaterThan(0);
    }
    expect(paintBuckets(map, 4)).toEqual(buckets);
  });

  it('finds the newest paint under a spot', () => {
    const old: Splat = { x: 5, y: 5, size: 1, paint: 0, shape: 1 };
    const fresh: Splat = { x: 5.5, y: 5, size: 0.5, paint: 2, shape: 2 };
    expect(paintUnder([[old], [fresh]], { x: 5.5, y: 5 })).toBe(2);
    expect(paintUnder([[old], [fresh]], { x: 4.5, y: 5 })).toBe(0);
    expect(paintUnder([[old], [fresh]], { x: 9, y: 9 })).toBeUndefined();
  });
});

describe('footprints', () => {
  const puddle: Splat = { x: 5, y: 5, size: 0.6, paint: 3, shape: 1 };
  const walkAlong = (trail: ReturnType<typeof createPaintTrail>, from: number, to: number) => {
    const walker = { x: from, y: 5 };
    for (let x = from; x <= to; x += 0.05) {
      walker.x = x;
      updatePaintTrail(trail, walker, [[puddle]], 1 / 60);
    }
  };

  it('leaves none until the walker steps in paint', () => {
    const trail = createPaintTrail({ x: 1, y: 5 });
    walkAlong(trail, 1, 4.2);
    expect(trail.footprints).toHaveLength(0);
  });

  it('leaves footprints in the paint picked up, for a while after the splat', () => {
    const trail = createPaintTrail({ x: 1, y: 5 });
    walkAlong(trail, 1, 14);
    expect(trail.footprints.length).toBeGreaterThan(PAINTED_STEPS - 1);
    expect(trail.footprints.every((f) => f.paint === 3)).toBe(true);
    expect(Math.max(...trail.footprints.map((f) => f.x))).toBeLessThan(5.6 + PAINTED_STEPS * 0.4);
  });

  it('fades footprints out and then removes them', () => {
    expect(footprintOpacity(0)).toBe(1);
    expect(footprintOpacity(FOOTPRINT_LIFE * 0.75)).toBeGreaterThan(0);
    expect(footprintOpacity(FOOTPRINT_LIFE * 0.75)).toBeLessThan(1);
    expect(footprintOpacity(FOOTPRINT_LIFE)).toBe(0);
    const trail = createPaintTrail({ x: 1, y: 5 });
    walkAlong(trail, 1, 7);
    expect(trail.footprints.length).toBeGreaterThan(0);
    updatePaintTrail(trail, { x: 7, y: 5 }, [[puddle]], FOOTPRINT_LIFE);
    expect(trail.footprints).toHaveLength(0);
  });

  it('keeps at most the cap, dropping the oldest first', () => {
    const everywhere: Splat = { x: 50, y: 5, size: 100, paint: 1, shape: 1 };
    const trail = createPaintTrail({ x: 0, y: 5 });
    const walker = { x: 0, y: 5 };
    for (let i = 0; i < 2000; i++) {
      walker.x += 0.05;
      updatePaintTrail(trail, walker, [[everywhere]], 0.001);
    }
    expect(trail.footprints).toHaveLength(FOOTPRINT_CAP);
    const ages = trail.footprints.map((f) => f.age);
    expect(ages).toEqual([...ages].sort((a, b) => b - a));
    expect(trail.footprints.at(-1)!.x).toBeCloseTo(walker.x, 0);
  });
});

describe('paint balloons', () => {
  const map = layoutMidway(['water-cannon']);

  it('land inside the hedge on open tiles', () => {
    const random = seededRandom(4);
    for (let i = 0; i < 50; i++) {
      const s = balloonSplat(map, 4, random);
      expect(isBlocked(map, Math.floor(s.x), Math.floor(s.y))).toBe(false);
      expect(s.x - s.size).toBeGreaterThan(1);
      expect(s.y + s.size).toBeLessThan(map.height - 1);
    }
  });

  it('burst every few seconds and leave a splat once their paint lands', () => {
    const random = seededRandom(5);
    const rain = createPaintRain(random);
    let t = 0;
    while (rain.balloons.length === 0) {
      updatePaintRain(rain, map, 4, 0.1, random);
      t += 0.1;
    }
    expect(t).toBeGreaterThanOrEqual(3);
    expect(t).toBeLessThanOrEqual(6.1);
    expect(rain.landed).toHaveLength(0);
    updatePaintRain(rain, map, 4, BALLOON_HANG + BALLOON_FALL, random);
    expect(rain.landed).toHaveLength(1);
    updatePaintRain(rain, map, 4, BALLOON_SPLASH, random);
    expect(rain.balloons).toHaveLength(0);
  });

  it('keep at most the cap of new splats, removing the oldest first', () => {
    const random = seededRandom(6);
    const rain = createPaintRain(random);
    for (let i = 0; i < 20000; i++) updatePaintRain(rain, map, 4, 0.05, random);
    expect(rain.landed).toHaveLength(BALLOON_SPLAT_CAP);

    const splats: Splat[] = [];
    const make = (shape: number): Splat => ({ x: 3, y: 3, size: 0.3, paint: 0, shape });
    for (let i = 0; i < 3; i++) expect(addSplat(splats, make(i), 3)).toEqual([]);
    expect(addSplat(splats, make(3), 3)).toEqual([make(0)]);
    expect(splats.map((s) => s.shape)).toEqual([1, 2, 3]);
  });
});
