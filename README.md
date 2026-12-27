# Fox & Hen

Can two foxes stop twenty hens from taking the henhouse? Play either side against six computer levels or share a board with a friend. Open a position in Analysis to compare moves and see which results are proved.

![A game of Fox & Hen on the wooden board](docs/play.png)

## Play locally

Use Node.js 24 and npm. Public hosting is pending. No account or service keys are needed to play on your machine.

```sh
npm ci
npm run dev
```

- Play the computer or another person on one board. Switch between English and German at any time.
- Solve [384 verified puzzles](docs/PUZZLE_ARCHITECTURE.md), including a daily challenge that changes at midnight UTC. A slower win earns different feedback from a loss.
- Try [private rooms](docs/MULTIPLAYER_ARCHITECTURE.md) locally. Run the following in a second terminal and open **New game → Play online** in two separate browser profiles on the same machine.

```sh
npm ci --prefix rooms
npm run rooms:dev
```

## Inside the engine

The board fits in two 33-bit masks. Legal actions include complete capture chains, preserving the order of every landing and victim. A second implementation on an array of cells checks positions independently. A browser Web Worker keeps search off the interface thread.

Iterative alpha–beta search reuses transpositions. The experimental H7 ordering model grew out of reinforcement learning and is paired with H4 evaluation. Neural evaluations are estimates. Certified endgame choices take priority in assisted play and analysis. You can play, ask for hints, review a game or take eight lessons in English or German.

## What is solved?

The standard opening remains open. Ten complete endgame domains cover **2,572,458 positions**, or 1,287,304 reflection classes, including 300,580 proven draws before reflection. The research pipeline independently checked the original evidence and 145 additional local proof roots before packing the distribution. A checksum identifies those released bytes. It cannot prove a game result.

## Reproduce the checks

```sh
npm test
npm run typecheck
npm run puzzles:verify
npm run build
npm run rooms:test
```

The main package builds independently. The last command needs the rooms installation above. Stop the local room service before browser tests. See [running, testing and deploying](docs/OPERATIONS.md) for the browser checks, optional services and public build settings.

## Permissions

The original code, artwork, research and data have no general redistribution licence. See [permissions](LICENSE.md) and [third-party notices](THIRD_PARTY_NOTICES.md).
