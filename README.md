# Fox & Hen

Can two foxes stop twenty hens from taking the henhouse? Play this traditional asymmetric strategy game, then use the same board to find out which moves a search engine prefers and which moves have a mathematical proof.

[Play online](https://fox-and-hen.pages.dev/) · [Explore the research](https://fox-and-hen.pages.dev/#research) · [How puzzles are verified](docs/PUZZLE_ARCHITECTURE.md)

![Fox & Hen on the wooden board, with the current position and game controls](docs/play.png)

## Features

- Play either side against six AI levels, share a board locally or invite a friend to a private online room. Rooms need no player accounts.
- Solve **384 independently verified puzzles** across eight categories. The daily challenge changes at midnight UTC. A slower winning move gets different feedback from a losing one.
- Ask for a hint, explore a position, follow a suggested line or review an entire game.
- Learn through eight interactive lessons. Switch between English and German and choose whether to save progress on this device.

## Technical highlights

Two 33-bit bitboards represent the pieces. One legal action includes the whole capture sequence, with every landing and victim in order. A separate array-based engine checks moves independently.

The browser runs iterative alpha–beta search in a Web Worker. Transposition tables reuse earlier results. Neural evaluation and learned move ordering draw on self-play and reinforcement-learning experiments. In assisted play, exact policies take priority wherever they apply.

## Mathematical research

Ten complete endgame regions contain **2,572,458 exactly solved positions**, including **300,580 proven draws**. Folding left-right reflections reduces the inventory to **1,287,304 canonical classes**. The longest exact fox win in these regions takes 69 complete turns against optimal defense.

The research pipeline checks the endgame evidence and 145 additional local proof roots independently. The browser distinguishes exact outcomes, proven upper bounds and heuristic estimates. **The standard opening remains unsolved.** This distribution contains the packed results and puzzle verifier. The full research archives stay separate.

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
