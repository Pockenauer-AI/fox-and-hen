# Fox & Hen

**[Play Fox & Hen online](https://fox-and-hen.pages.dev/)** · [Daily puzzle](https://fox-and-hen.pages.dev/#puzzles) · [Research](https://fox-and-hen.pages.dev/#research)

Can two foxes stop twenty hens from taking the henhouse? Play either side of this asymmetric strategy game and explore which moves the computer can prove.

![Fox & Hen on the wooden board, with the current position and game controls](docs/play.png)

## Features

- Choose from **six AI levels**, play on the same board or invite a friend to a private online room. No account is required. Master budgets about three seconds for the whole decision, including worker startup and evidence loading.
- Pick a **playing style** at any difficulty. **Aggressive** is the default for new computer games. It plays for a win and may risk losing a drawn position. **Optimal** prefers a safe draw to a loss. With local saving enabled, your choice carries over to the next game.
- Solve **384 independently verified Classic D puzzles** across eight categories. The daily challenge changes at midnight UTC. A slower winning move gets different feedback from a losing one.
- Standard R is the default. Threefold repetition of the same board with the same player to move ends the game in a draw. Classic D allows continued play. Older games and rooms keep their rules.
- Ask for a hint, explore a position, follow a suggested line or review an entire game.
- Learn through eight interactive lessons. Switch between English and German and choose whether to save progress on this device.

## Technical highlights

Two 33-bit bitboards represent the pieces. One legal action includes the whole capture sequence, with every landing and victim in order. A separate array-based engine checks moves independently.

The browser runs iterative alpha–beta search in a Web Worker. Transposition tables reuse earlier results. Neural evaluation and learned move ordering draw on self-play and reinforcement-learning experiments. From Hard through Master both styles take a compatible verified win first. Optimal also follows drawing and longest-resistance policies. Outside proof coverage, both rely on estimates.

## How Aggressive plays

Aggressive treats a draw and defeat equally when scoring a finished game. It considers several plausible replies and looks for ways to convert a defensive error. It can decline a repetition, prepare a sacrifice or switch the attack to another entry. A third occurrence still ends a Standard game.

Hints, Analysis and certified puzzles keep their usual mathematical meaning. A risky computer move can therefore differ from the recommendation. Changing the style in a game leaves the moves already played intact.

With automatic engine selection in Standard R, **Aggressive Master uses H6-noValue for hens and H8V for foxes**. Hard and Expert use H8V on both sides. Optimal keeps the previous H8V behavior. These choices apply when no compatible winning policy takes priority.

## What changed in W11

The foxes can now prove short wins by checking every legal hen reply, up to seven complete turns. A shorter jump can be the only way to win. In one [tested position](website/master.test.ts), taking two hens lets the hens fill the house immediately. Taking one leaves two possible replies, and the foxes can win after either.

The browser keeps the latest completed search result and prepares a legal move before waiting for optional files. When time runs short it can play without a missing table or model. A slow connection can still cost the computer a winning line. Browser suspension or a busy operating system can delay the visible response.

### How much stronger is it?

The evidence supports better coverage and faster search. **The comparison did not show a higher win rate.** We paired the released W10 worker and the W11 candidate on the same 32 starting positions in Standard R, with a three-second decision limit, Aggressive style and the opening book disabled. The opponents were computer policies. A game still running at 120 turns counted as unfinished.

| Side and opponent | W10 wins | W11 wins | Unfinished W10 / W11 |
|---|---:|---:|---:|
| Foxes against Easy and Intermediate | 8/8 | 8/8 | 0 / 0 |
| Foxes against stronger and held-out opponents | 4/16 | 3/16 | 10 / 9 |
| Hens against all opponents | 2/8 | 2/8 | 2 / 2 |

Neither side met the predeclared condition to extend the trial. With so many unfinished games, the eventual outcome is uncertain. We kept both evaluators. A new neural model and experimental rankings based on estimated opponent errors also failed to earn a place in Master. Those rankings estimate chances against a particular opponent. Only verified evidence can establish a forced win.

## Mathematical research

W11 makes **375,273,700 exactly solved Classic D positions** available, including **99,547,148 proven draws**. Left-right reflection reduces this to **187,671,450 classes**. The longest verified wins take **122 turns for foxes** and **67 for hens** against optimal defense. A turn includes every jump in a capture sequence.

The seven extra packs cover 39,946,680 positions across 54 regions with nine to eleven hens. An independent board implementation checked 160,417,213 legal continuations. The browser checks repetition history before applying a Classic result to a Standard game.

In a targeted test of 12 newly covered fox wins, the same controller finished 8 without the new packs and all 12 with them. Each test used a 100 ms search allowance and an opponent that delayed defeat as long as possible within verified play. The sample measures conversion on those selected positions. It cannot predict how often they arise in ordinary play.

The original table and 69 optional packs total 58,322,932 compressed bytes. The browser loads evidence on demand and verifies its integrity. The 66 row-pattern packs share a 32 MiB decoded cache, separate from the original table, three earlier packs and working memory.

**H8V remains the evaluator for assisted Optimal play in Standard.** H9 studied 100,000 new Standard self-play games, 220,000 distinct blockade exercises and about 6.6 million distinct training states. Nineteen CUDA runs took 30 minutes and 38 seconds. The newer models showed no conclusive advantage in timed games. The main gain comes from broader exact coverage.

Another 145 local proof roots are counted separately. In a studied D1 blockade, the hens can avoid losing with either side to move. A forced win remains unproved, and the playing engine may choose a different strategy. **The standard opening remains unsolved.**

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
