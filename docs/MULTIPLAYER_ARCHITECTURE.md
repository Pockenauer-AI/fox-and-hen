# Private multiplayer

## Authority and identity

The static site talks to a single Worker on a separate HTTPS origin. It checks the origin, request shape and rate before routing each unpredictable 100-bit invitation code to one SQLite-backed MatchRoom. Production allows the exact Pages origin only. Development additionally requires the local binding and loopback host. An invitation is a bearer invitation to the vacant seat. Anyone who receives it could claim that seat first. No public list, profile, spectator, chat or player search exists.

POST /rooms accepts JSON v1 with op create plus side and key, check plus id, or join plus id and key. A check shows the remaining side before explicit confirmation. Both players generate independent 256-bit random credentials with Web Crypto. The browser keeps a per-room rejoin key in local storage for this requested service. The object retains SHA-256 digests. A private profile is important on shared devices. The invitation includes only the id in a fragment.

GET /socket upgrades to WSS using subprotocol entries fox-v1, r.ID and s.KEY. Only fox-v1 is echoed. Never record the handshake headers. The Worker has no application logging. The object binds an authenticated hibernating socket to a seat using an attachment. Reopening that seat supersedes the older socket. Presence is advisory. If the connection breaks, the browser retries with bounded backoff, reauthenticates, receives the full committed snapshot and reconstructs and checks the position. It does not retransmit moves. Refresh and closing the tab preserve the seat. Explicit Leave removes the local key without opening that seat to a stranger or recording a resignation.

## Protocol and lifecycle

A command contains v=1, id, match, rev and op. The socket supplies seat authority. Exactly one mutation may consume a revision. The server reads the current record after authentication, checks the revision and uses Durable Object storage input and output gates for serialized updates and write-before-broadcast. Stale or illegal actions get the current snapshot with rejected set. Snapshots omit digests. Disconnection does not change the result.

- MOVE adds a single string containing the source, ordered landings and ordered victims. The shared audited engine enumerates complete actions and computes both successor and terminal status. Standard D has global compulsory capture and same-fox continuation. A chain stops immediately upon material victory. No server AI runs.
- OFFER, ACCEPT and DECLINE manage a draw offer. Only the other seat can accept. A move clears the offer. RESIGN ends a game for the authenticated seat. Agreement and resignation are separate metadata, outside mathematical values. No repetition adjudication applies.
- REMATCH includes a boolean swap proposal. AGAIN from the other seat resets the board, clears the previous history, changes seats if agreed, increments match and advances the revision. DECLINE rejects a proposal. Export the game before accepting. Exports include onlineResult without private identifiers. Analysis replays the board moves.
- The room denies access 24 hours after creation even across rematches. One alarm closes sockets and removes storage. Delays can occur during outages. Expired reads also trigger cleanup. The browser purges expired credentials on opening Online. Provider recovery data can outlast the live object.

Messages and HTTP bodies are limited to 512 bytes before JSON parsing. A socket has a limit of 24 commands per ten seconds. Handshakes and room calls have a per-location IP limit of 36 per minute including at most six creations. The 2,000-action ceiling stops further moves without declaring a winner. Players can still agree a draw or resign. See [hosting limits](FREE_HOSTING_AND_LIMITS.md). No hints, edits, AI or unilateral undo are offered in the match. The design cannot prevent consulting external tools.
