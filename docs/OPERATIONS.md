# Running the project

[Play Fox & Hen](https://fox-and-hen.pages.dev/) · [Daily puzzle](https://fox-and-hen.pages.dev/#puzzles) · [Research](https://fox-and-hen.pages.dev/#research)

To invite a friend, choose **New game → Play online**, create a room and share its private invitation. Keep the link private. Rooms expire after 24 hours. An unavailable room service leaves local play, browser AI and puzzles available. Visitor statistics are off until enabled separately in Privacy or Settings.

Node 24 with npm is recommended. Run all commands from the repository root. Start the website with `npm ci` and `npm run dev`. Work on localhost or 127.0.0.1 so Web Crypto works. Test the optimized static bundle with `npm run build` and `npm run preview`. The site uses fragment navigation and serves verified assets relative to the document.

## Playing the computer

Choose a difficulty when starting a computer game. The control on the board changes the level for the current game. The computer always plays for a win. Older saves and imports keep their rules, move lists, results and difficulty. Former strategy preferences have no effect. Disabling saving keeps preferences in the current browser session.

Analysis and hints assess the position independently. Choose **Certified only** in Analysis to request verified evidence. A move without a proof can still be a useful estimate. Solving a puzzle uses the puzzle's original Classic D objective.

## Additional checks

- `npm test` exercises the rules, repetition history, save migration, search, proof checking and room compatibility. `npm run typecheck` checks the site. The release includes compact models, an opening book, verified sparse policies, the original table and optional endgame packs. The original solver and research archives are separate.
- Ordinary builds use a pinned WebAssembly module. To reproduce it, select Rust 1.83.0 with the matching `wasm32-unknown-unknown` standard library, then run `node website/tools/rebuild.mjs`. The script compiles into a temporary directory and compares both the SHA-256 digest and the complete binary. The worker's response header permits WebAssembly compilation. The document retains its own script policy. Test the fallback path with the module blocked.
- `npm run puzzles:generate` rewrites the catalogue and its digest from the approved browser table. `npm run puzzles:verify` checks all objectives with the independent reference board. See [puzzles](PUZZLE_ARCHITECTURE.md).
- `npm ci --prefix rooms` installs development tools from the second lockfile. Run `npm run rooms:check`, `npm run rooms:test` or `npm run rooms:dev`. The development process listens on loopback port 8787 and stores room data under the ignored .wrangler directory. Stop it with Ctrl+C. See [rooms](MULTIPLAYER_ARCHITECTURE.md).
- For browser tests, install Google Chrome and run `npm install --prefix .check --no-save playwright-core@1.66.1`. Build, stop the local room service and run `npm run platform:test` then `npm run website:test`. The first test starts its own emulator. The second exercises the built worker, models, tables, storage and hosting headers. Set FOX_EXECUTABLE for another Chromium executable.

## Publishing an authorized release

Development and tests never deploy. The configured host and origin are specific to this project. Check rights, the legal notice and [free service limits](FREE_HOSTING_AND_LIMITS.md) first. Use a static Pages Direct Upload project. Do not expose this repository as a web root.

1. Supply actual public publisher fields in ignored `website/publisher.local` as JSON with name, municipality, email and confirmed. The last field must be true only after approval. Check both localizations. A build without these fields is a private draft.
2. If rooms are approved, check the exact production origin in `rooms/worker.ts`, log in with the pinned Wrangler and verify the Free plan. In `rooms` run `npx wrangler deploy --dry-run`. For an update, verify existing rooms and save the current deployment and version before `npx wrangler deploy`. Keep the SQLite namespace, v1 migration and rate limits intact. Test an old Classic room and a new Standard room before enabling the new client. Keep observability off. Record the version and confirm the actual endpoint.
3. Ignored `website/hosting.local` accepts public JSON fields. Set rooms to that HTTPS origin, github to true only for the published project, and analytics to a Web Analytics public site token only for the matching hostname. Omit unconfigured services. Do not enable automatic beacon injection. Never put API credentials in these files.
4. Rebuild, repeat the checks above and inspect `dist` including its headers and notices. Only after approval, run `npx wrangler@4.177.0 pages deploy dist --project-name=fox-and-hen --branch=main` with the correct authenticated account. Check TLS, content hashes, deep links, disabled metrics by default and a real private match in separate browsers.
5. Keep the prior production deployment and Worker version. Use Pages → Deployments → Rollback to a verified production build. Restore a compatible Worker version using Workers → Deployments. Do not delete the room namespace. After a rollback, verify the production hostname, the restored assets and room compatibility.
