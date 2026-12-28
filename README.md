# Fox & Hen

**[Play Fox & Hen online](https://fox-and-hen.pages.dev/)** · [Daily puzzle](https://fox-and-hen.pages.dev/#puzzles) · [Research](https://fox-and-hen.pages.dev/#research)

Can two foxes stop twenty hens from taking the henhouse? Play either side of this asymmetric strategy game and explore which moves the computer can prove.

![Fox & Hen on the wooden board, with the current position and game controls](docs/play.png)

## Features

- Choose from **six AI levels**, play on the same board or invite a friend to a private online room. No account is required. Master searches for up to three seconds per move, plus any time needed to load evidence.
- Solve **384 independently verified Classic D puzzles** across eight categories. The daily challenge changes at midnight UTC. A slower winning move gets different feedback from a losing one.
- Standard R is the default. Threefold repetition of the same board with the same player to move ends the game in a draw. Classic D allows continued play. Older games and rooms keep their rules.
- Ask for a hint, explore a position, follow a suggested line or review an entire game.
- Learn through eight interactive lessons. Switch between English and German and choose whether to save progress on this device.

## Technical highlights

Two 33-bit bitboards represent the pieces. One legal action includes the whole capture sequence, with every landing and victim in order. A separate array-based engine checks moves independently.

The browser runs iterative alpha–beta search in a Web Worker. Transposition tables reuse earlier results. Neural evaluation and learned move ordering draw on self-play and reinforcement-learning experiments. In assisted play, exact policies take priority wherever they apply.

## Mathematical research

W9 covers **335,327,020 exactly solved Classic D positions**, including **81,961,255 proven draws**. Left-right reflection reduces this to **167,695,794 classes**. The longest verified wins take **122 turns for foxes** and **67 for hens** against optimal defense. A turn includes every jump in a capture sequence.

This is 14.09 times the W8 inventory and 130.35 times the W7 inventory. Independent checks covered over 1.23 billion representative moves across 439 new regions. The browser checks the history before applying a Classic result to a Standard game.

The original table and 62 optional packs total 53,841,740 compressed bytes. The browser loads evidence on demand and verifies its integrity. The 59 new packs share a 32 MiB decoded cache. Play can continue with a legal estimate if optional data is unavailable.

**H8V remains the practical evaluator** for assisted Standard play. H9 studied 100,000 new Standard self-play games, 220,000 distinct blockade exercises and about 6.6 million distinct training states. Nineteen CUDA runs took 30 minutes and 38 seconds. The newer models showed no conclusive advantage in timed games. The main gain comes from broader exact coverage.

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
