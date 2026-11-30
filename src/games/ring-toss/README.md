# Ring Toss

Land rings on the necks of the bottles at the back of the booth before you run
out.

## How to play

- Move the mouse to aim. The circle shows where a ring thrown now would land.
- Your hand sways left and right, so the circle drifts: time your throw.
- Click to throw a ring. It lands where the circle was when you clicked.
- Each ring is dipped in a random paint colour from the carnival's theme, and
  drips paint as it flies.
- You have 10 rings. The round ends when you have thrown them all and the last
  one has landed.
- Click again on the game over screen to play another round.

## Scoring

A ring scores when it lands within 14 px of a bottle's neck. Bottles further
back score more:

| Row    | Points |
| ------ | ------ |
| Back   | 30     |
| Middle | 20     |
| Front  | 10     |

A bottle can take more than one ring, and each one scores. A ring that rings a
bottle bursts into a splat of its paint over the bottle, with spray dots around
it. A ring that lands anywhere else is a miss, and leaves a smaller splat of its
paint on the booth floor. The splats stay until the round ends, so the booth
gets more colourful with each throw. The paint is only for looks: it never
changes the score.

Your final score is saved to the carnival's score board when the round ends.

## Files

- `game.ts`: the game logic (`createState`, `throwRing`, `step`, `bottleAt`,
  `swayAt`), the paint logic (`pickPaint`, `makeSplat`, `addDrip`) and the
  `ringToss` entry, the default export the midway finds. The lasting splats are
  drawn once each onto an offscreen canvas, and at most 40 drips are in the air
  at once, so the game stays fast on slow laptops.
- `game.test.ts`: tests for the game logic.
