# Fox & Hen

**[Play Fox & Hen online](https://fox-and-hen.pages.dev/)** · [Daily puzzle](https://fox-and-hen.pages.dev/#puzzles) · [Research](https://fox-and-hen.pages.dev/#research)

Can two foxes stop twenty hens from taking the henhouse? Play either side of this asymmetric strategy game and explore which moves the computer can prove.

![Fox & Hen on the wooden board, with the current position and game controls](docs/play.png)

## Features

- Choose from **six AI levels**, play on the same board or invite a friend to a private online room. No account is required. Master budgets about three seconds for the whole decision, including worker startup and evidence loading.
- Choose a difficulty and the computer handles strategy. It looks for a win and may risk losing a drawn position. Earlier saves and imported games keep their rules, history, results and level.
- Solve **384 independently verified Classic D puzzles** across eight categories. The daily challenge changes at midnight UTC. A slower winning move gets different feedback from a losing one.
- Standard R is the default. Threefold repetition of the same board with the same player to move ends the game in a draw. Classic D allows continued play. Older games and rooms keep their rules.
- Ask for a hint, explore a position, follow a suggested line or review an entire game.
- Learn through eight interactive lessons. Switch between English and German and choose whether to save progress on this device.

## How the computer plays

With nine hens left, one jump wins. Earlier in the game a longer jump can be a trap. In a [position with eleven hens](https://fox-and-hen.pages.dev/#analysis?v=2&rules=R&p=3433f.2400.foxes%7C3433f.2400.foxes%3A1), the fox on E3 can take two hens by jumping to C5 and then A3. That leaves E3 open and the hens can fill the house immediately. The other fox can take just one hen by jumping from A4 to C4. The hens have two replies and the foxes can win on the next turn after either one. The [tactical test](website/master.test.ts) checks both replies.

The computer considers complete moves, including every landing and victim in a compulsory capture sequence. It looks for ways to restrict access to the house, keep both foxes mobile and punish mistakes. From Hard through Master it takes a verified winning line when one is available and compatible with the game's history. It prefers the shortest proven win. The first three levels deliberately leave room for practice.

On Intermediate, Hard and Expert, the hens now check complete fox jumps when choosing between estimated moves in Standard play. They prefer a safe move when one is available. They can still sacrifice a piece to force a win, or when their search finds that all quiet moves lose. Even if a slow device cannot finish the first search, the hens look for a move that avoids an immediate jump. Among safe choices they also favor supported advances and moves that restrict the foxes.

**Analysis is independent.** A hint may recommend keeping a draw even when the playing computer risks it. Analysis distinguishes an exact distance from a verified upper bound. A bound of seven means the side can finish in at most seven turns. A faster win might exist. One turn is one player's complete move.

## What changed in W12

The former style controls are gone. Set the difficulty on the board or when starting a game. The computer uses one strategy at each level, including when you import an older game.

The browser represents both armies with 33-bit bitboards. Iterative alpha–beta search runs in a Web Worker. A separate cell-array implementation checks the rules in tests. The proof checker replays every required defense before accepting a new tactical win. A small optional WebAssembly module accelerates this search. The [build instructions](docs/OPERATIONS.md) include a reproducibility check.

Master starts the clock before the worker starts. The browser prepares a legal action first and keeps the latest completed search result. Missing or damaged files can reduce playing strength. A slow connection can cost a winning line. Suspending the browser or a busy operating system can delay the visible response. Solo games and analysis run locally.

### How we measure strength

Try [a position with seven choices](https://fox-and-hen.pages.dev/#analysis?v=2&rules=R&p=65020027.2010.foxes%7C65010017.2008.hens%3A1%7C65010017.2100.foxes%3A1%7C65010027.2008.foxes%3A1%7C65010027.2010.hens%3A1%7C65020027.2010.foxes%3A1) from a test game. The foxes have seven legal moves and need just one capture. A4–B4 forces a win in 13 turns against the longest defense. Each of the other six moves lets the hens hold a draw. The previous version chose D2–E3 in this game. The expanded endgame data lets W12 prove the win. This example was chosen to illustrate the difference.

A victory counts only when the game reaches a winning terminal position. We report losses, draws and games still running at the move limit separately. Comparisons use the same starting positions and computer opponents on both sides of the comparison. The opponents model different strengths and approaches. They cannot tell us how often a particular human would win.

In an independent three-second browser test, the new Master fox controller won **15 of 32 games** against strong, fallible and adversarial opponents. The previous release won **7 of 32** from the same starts. Seven games with the new controller and twelve with the previous one were still unfinished at 360 turns. Neither controller beat the six held-out adversaries.

Across all 42 fox starts, the new controller won 24 games and the previous release won 15. The experimental hen controller won four of 14 against zero for the previous one. That result fell short of the statistical threshold set before play. W12 therefore uses the [G4leaf evaluator for foxes and H6-noValue for hens](website/master.ts).

## Mathematical research

**The opening remains unsolved.** Neither side has a proven way to force a win or even to avoid defeat from the initial position. In a separate blockade with foxes on D1 and D5, the hens can avoid losing whichever side moves first. A forced win there remains an open question.

W12 makes **822,667,390 exactly solved Classic D positions** available, including **267,391,556 proven draws**. We count the side to move. Combining left–right reflections gives 411,389,986 classes. Some positions may be unreachable from the opening. Another 145 local proof roots are counted separately.

The 58 additional endgame packs cover 447,393,690 positions in 363 regions. The browser checks the history before applying a Classic result to a Standard game. For repetition, a mirror image is a different position unless it is physically identical.

The original table and 127 additional packs total 104,776,418 compressed bytes. Only relevant files load during play. Each file is verified against its digest. The 124 row-pattern packs share a 32 MiB decoded cache, separate from the original table, three earlier packs and other working memory.

## Getting started

Use Node.js 24 and npm. No service credentials are required for local development.

```sh
npm ci
npm run dev
```

To play a friend locally, open a second terminal and run the room service. Use two browser profiles on the same machine and choose **New game → Play online**.

```sh
npm ci --prefix rooms
npm run rooms:dev
```

Run `npm test`, `npm run typecheck`, `npm run puzzles:verify` and `npm run build` from the project root. With the room tools installed, `npm run rooms:test` checks the service and replays completed games.

## Architecture and documentation

React and TypeScript render the board. Solo play, analysis and [puzzles](docs/PUZZLE_ARCHITECTURE.md) run in the browser. A Cloudflare Worker routes [private games](docs/MULTIPLAYER_ARCHITECTURE.md) to one SQLite-backed Durable Object per room, which validates moves using the same game engine.

[Build, test and deploy](docs/OPERATIONS.md) · [Free hosting limits](docs/FREE_HOSTING_AND_LIMITS.md)

## Permissions and acknowledgements

The creator retains the rights to the original code, artwork, text and data. Public visibility allows inspection and downloads and grants no general redistribution licence. See [permissions](LICENSE.md) and [third-party notices](THIRD_PARTY_NOTICES.md) for the applicable terms, including those for React, DM Sans and Fraunces.
