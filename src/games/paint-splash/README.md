# Paint Splash

Throw paint balloons at the paper targets sliding across a big blank canvas.
Every balloon leaves a splat, so each round paints a new picture.

## How to play

- Move the mouse to aim and click to throw a paint balloon, or tap where you
  want it to land.
- The balloon flies in an arc and bursts where you aimed, hit or miss. Each
  balloon is a random paint colour from the carnival's theme.
- A target you hit wobbles, then falls off its rail, and a fresh one slides in.
- Three hits in a row make a big rainbow splat. Every third hit in a streak
  does it again, and a miss starts the streak over.
- You have 15 balloons. The round ends when the last one has burst, and you
  see the painting your throws made.
- Click again on the game over screen to play another round with a blank canvas.

## Scoring

Each target has base points: 10 for every 60 px/s of speed, rounded up, plus
20 for a small target or 10 for a medium one:

| Rail   | Size   | Speed    | Base points |
| ------ | ------ | -------- | ----------- |
| Top    | Small  | 180 px/s | 50          |
| Middle | Medium | 120 px/s | 30          |
| Bottom | Large  | 60 px/s  | 10          |

Where the balloon lands on the target multiplies the base points:

| Where                  | Multiplier |
| ---------------------- | ---------- |
| Inner third (bullseye) | x3         |
| Middle third           | x2         |
| Outer third            | x1         |

A miss scores nothing. Your final score is saved to the carnival's score board
when the round ends.

## Files

- `game.ts`: the game logic (`createState`, `throwBalloon`, `clampAim`, `step`, `burst`,
  `balloonPosition`, `scoreForHit`, `createSplat`, `addParticles`) and the
  `paintSplash` entry, the default export the midway finds.
- `game.test.ts`: tests for the game logic.
