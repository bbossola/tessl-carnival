# Squash-a-Snail

Cartoon paint snails crawl across the booth towards a prize cake. Stomp them
with a big rubber boot before they get there. The snails are made of paint, so
every squash bursts into a splat of paint.

## How to play

- Snails set off from the left of the booth along four lanes and crawl to the
  cake on the right.
- Move the mouse to hold the boot over a snail and click to stomp, or tap the
  snail.
- Now and then a golden snail crawls by. Stomp it for a big bonus.
- Ladybugs crawl in the lanes too. Leave them be: a stomp on a ladybug loses
  points, and it flies off.
- As the round goes on, the snails come faster and more often.
- The round ends after 45 seconds, or when 3 snails reach the cake. Ladybugs
  that reach the cake don't count.
- Click again on the game over screen to play another round.

## What you see

- Each snail leaves a shiny trail in its own paint colour. Trails stay until
  the round ends.
- The boot stretches as it comes down and squashes flat on impact, with a small
  screen shake.
- A squash bursts into a paint splat with spray dots. The snail's shell pops
  off, spins, and lands flat with cartoon stars.
- Three or more quick squashes in a row, each within 0.8 seconds of the
  last, make a combo: from the third on, each one gives a confetti burst and a
  bigger splat.
- A stomp that misses leaves a boot print and a puff of dust.
- Splats and boot prints stay until the round ends, like the trails.

## Scoring

| Stomp        | Points                                        |
| ------------ | --------------------------------------------- |
| Snail        | 10 for every 30 px/s of its speed, rounded up |
| Golden snail | 100                                           |
| Ladybug      | -25, but your score never goes below 0        |
| Miss         | 0                                             |

Snails crawl at 40 to 70 px/s at the start of the round and up to 120 to
150 px/s by the end, so a snail is worth 20 to 30 points early on and 40 to 50
late in the round. Combos don't add points. Your final score is saved to the
carnival's score board when the round ends.

## Files

- `game.ts`: the game logic (`createState`, `step`, `stomp`, `spawnCreature`,
  `pickKind`, `pointsFor`, `creatureAt`, `makeSplat`, `popShell`,
  `addParticles`, `spawnInterval`, `baseSpeedAt`) and the `squashASnail` entry,
  the default export the midway finds.
- `game.test.ts`: tests for the game logic.
