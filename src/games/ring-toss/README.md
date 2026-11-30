# Ring Toss

Land rings on the necks of the bottles at the back of the booth before you run
out.

## How to play

- Move the mouse to aim. The circle shows where a ring thrown now would land.
- Your hand sways left and right, so the circle drifts: time your throw.
- Click to throw a ring. It lands where the circle was when you clicked.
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

A bottle can take more than one ring, and each one scores. A ring that lands
anywhere else is a miss, marked with a cross.

Your final score is saved to the carnival's score board when the round ends.

## Files

- `game.ts`: the game logic (`createState`, `throwRing`, `step`, `bottleAt`,
  `swayAt`) and the `ringToss` entry, the default export the midway finds.
- `game.test.ts`: tests for the game logic.
