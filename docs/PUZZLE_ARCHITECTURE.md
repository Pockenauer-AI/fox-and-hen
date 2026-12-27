# Certified puzzles

## Evidence and objectives

Each entry is a constructed D position on cross33-v1 with v1/all/1/1/0, history none. No opening reachability is implied. The packed release in `website/assets/d.bin` contains the eligible complete endgame domains. The research build independently reopens their evidence before packing. It also checks sparse proof policies, which are outside the puzzle pool because every exercise needs complete alternatives. The source SHA-256 is `fc97a0a191a077afb7f58ef0e70ee6e28a5b1481e1f64116c7f206f53b8ac32c`.

Run `npm run puzzles:generate` to sample deterministically, cap repeated formations, remove reflected duplicates, reject automatic choices and assign grades. Branching relative to correct answers, jump length, quiet play, alternative slower wins and decisive distance inform the score. Grades are quartiles of this catalogue, with no measured human rating. Version 1 has 384 puzzles. The JSON stores a source digest and ordered records for the oriented board, objective, exact distance or null, and grade. The browser verifies the catalogue and table digests before using them.

| Exercise | Finite success condition |
| --- | --- |
| Winning move, only winning move | Play any win-preserving action. Only means exactly one such action, even counting slower wins. |
| Save the draw, only safe move | Play one draw-preserving action. Only counts all complete actions. |
| Multiple capture | Keep the win with a complete chain of two or more jumps. |
| Henhouse attack | Play a winning henhouse entry. Each winning choice in this group enters the house. |
| Win in three, endgame | Convert in exactly 3, 5 or 7 complete turns as displayed. Both sides count. |

`npm run puzzles:verify` opens the pinned table and uses the independent cell-array engine and a second address calculation. It compares all legal actions including ordered victims, replays children, checks terminal precedence, evaluates the full solution set and repeats in reflected orientation. For distance exercises the verifier visits all optimal player choices and every longest defense. Each step reduces remaining distance by one. The UI chooses the first tied defense. A slower win gets its own explanation. Missing evidence stops the exercise.

## Delivery and progress

The route loads a separate JS chunk, the 21,360-byte catalogue and the same table used by assisted play. No puzzle service is required. The daily ID is the nonnegative remainder of the UTC day number minus 20,819 modulo 384. Zero denotes the first entry. The rotation has no repeats within a cycle. Keep the order and version fixed. Schedule an incompatible catalogue for a UTC boundary with a new storage version. A date change updates the daily label without moving the board under the player.

Saving uses the existing opt-in. The versioned `fox-hen.puzzles.v1` record holds attempts, hints, reveals, solutions, completed UTC days, a resume ID and six recent IDs. Consecutive completed days through today or yesterday determine the streak. A reveal alone never solves an exercise. The independent count excludes hinted and revealed IDs even after retries. Reset in Puzzles, or stop saving in Settings. Invalid records fall back to empty progress and storage errors leave play available in memory.
