# Water Cannon

Splat the targets on the three rails with paint before you run out.

## How to play

- Move the mouse to aim the cannon, and click to fire a shot of paint.
- You have 15 shots. The game ends when the paint runs out and the last shot has landed.
- Click again on the game over screen to play another round.

## The look

- Each shot is a random paint colour from the carnival's theme.
- A shot that hits a target bursts into a splat with spray dots, and the target
  wobbles. The target keeps its splats, up to three, as it moves along its rail.
- A shot that misses leaves a splat with drips on the back wall of the booth.
  The wall splats stay until the round ends.

## Scoring

Each target scores 10 points for every 60 px/s of speed, rounded up:

| Rail   | Speed    | Points |
| ------ | -------- | ------ |
| Top    | 180 px/s | 30     |
| Middle | 120 px/s | 20     |
| Bottom | 60 px/s  | 10     |

Your final score is saved to the carnival's score board when the game ends.

## Options

Add `?shots=25` to the page URL to change the size of the tank, for example
`http://localhost:5173/?shots=25#/play/water-cannon`.

## Files

- `game.ts`: the game logic (`createState`, `fire`, `step`, `scoreForHit`), the
  splat logic (`makeSplat`, `splatTarget`, `splatWall`, `spray`) and the
  `waterCannon` entry, the default export the midway finds.
- `game.test.ts`: tests for the game logic.
