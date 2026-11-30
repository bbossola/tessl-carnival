# Whack-a-Clown

Clowns pop up from a row of holes at the front of the booth. Bop them with a
foam bat before they duck back down.

## How to play

- Click or tap a clown to swing the foam bat at it.
- Clowns pop up from random holes and duck back down after a short time.
- As the round goes on, clowns pop up more often and stay up for less time:
  a new clown every 0.9 seconds at the start, down to every 0.35 seconds at the
  end, and each one stays up for 1.3 seconds at the start, down to 0.7.
- The round lasts 30 seconds.
- Click again on the game over screen to play another round.

## Scoring

| Hit                                            | Points |
| ---------------------------------------------- | ------ |
| Fast hit, within 0.4 s of the clown popping up | 3      |
| Any other hit                                  | 1      |

A swing that misses every clown scores nothing. A clown you have already bopped
can't be hit again. Only the part of a clown above the hole's rim can be hit,
and the hit area rises and ducks with it.

Your final score is saved to the carnival's score board when the round ends.

## Effects

- A hit flashes the clown, shakes the screen a little and bursts into paint and
  custard blobs that fly out. It leaves a splat on the booth that drips and
  fades.
- Three or more hits in a row, each within 0.8 seconds of the last, make a
  combo: a bigger splat and a burst of confetti. A miss ends the run, so the
  next hit starts counting again.
- A miss shows a small puff of dust.
- The bat squashes and stretches as it swings.
- There are never more than 160 particles or 12 splats on screen, so the game
  stays fast on slow laptops.

## Files

- `game.ts`: the game logic (`createState`, `step`, `swing`, `scoreForHit`,
  `popInterval`, `upTimeAt`, `clownAt`, `riseOf`, `faceY`, and the effects: `splatBurst`, `confettiBurst`,
  `dustPuff`, `stepParticles`, `stepSplats`) and the `whackAClown` entry, the
  default export the midway finds.
- `game.test.ts`: tests for the game logic and the effects.
