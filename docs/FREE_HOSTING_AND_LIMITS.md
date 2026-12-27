# Free hosting and limits

Checked 27 December 2026. Target spend is €0 per month on the Free plans, with no domain purchase, paid plan, paid add-on or automatic upgrade. Check account subscriptions before each deployment. Usage is shared with other workloads. A quota is a ceiling, not capacity reserved for this game.

| Service | Free allowance and consequences |
| --- | --- |
| [Pages](https://developers.cloudflare.com/pages/platform/limits/) | 500 builds per month, 20,000 files, 25 MiB per file. This project uses local builds and Direct Upload with no Pages Functions. |
| [Workers](https://developers.cloudflare.com/workers/platform/limits/) | 100,000 requests per day, 10 ms CPU per HTTP request. The entry Worker handles routing and validation. |
| [SQLite Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) | 100,000 requests and 13,000 GB-s per day, 5 million rows read and 100,000 written per day, 5 GB storage across the account. KV calls on this backend count as SQLite work. Deletion also consumes writes. |
| [Per-object limits](https://developers.cloudflare.com/durable-objects/platform/limits/) | Default CPU budget 30 s per invocation, 128 MB isolate memory and 32 MiB maximum incoming WebSocket message. The application rejects payloads above 512 bytes. |
| [WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) | A connection costs a request. Incoming data messages count at 20 to 1 for request billing. Outgoing messages are free. Idle hibernation-eligible objects do not accrue duration. |
| [Alarms](https://developers.cloudflare.com/durable-objects/api/alarms/) | One scheduled alarm per object, at-least-once delivery with up to six retries on failure. Execution consumes request and duration allowance. |
| [Web Analytics](https://developers.cloudflare.com/web-analytics/) | Free dashboard. Use the manual beacon only after opt-in. |

Limits reset at midnight UTC for daily usage. Operations can fail when exhausted. A storage cap needs cleanup. The [rate limit binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) is approximate and per location. It is not a global spending guarantee. The Worker uses a SQLite class migration, hibernation, bounded histories and no polls. An unavailable room service leaves static play, AI, lessons, puzzles and analysis intact. Retry later if the room has not expired.

The [SQLite API](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/) describes point-in-time recovery within 30 days. Room access ends after 24 hours. Application deletion and the provider’s backup lifecycle are separate.

## Practical checks for the operator

1. In the [Cloudflare dashboard](https://dash.cloudflare.com/), select the deployment account. Check **Compute → Workers plans** for **Free · $0 · Current plan**. Under **Billing → Subscriptions** check for changes and paid add-ons. Recheck after deployments and provider notices.
2. In [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages), use the account overview for shared usage, then **fox-and-hen-rooms → Metrics** for request volume, CPU time and errors. Check the Durable Objects dashboard for the **MatchRoom** namespace, requests, duration and storage. Compare daily counters with the limits above. Inspect Pages deployments and ensure automatic analytics injection stays off.
3. For traffic and performance go to **Web Analytics → fox-and-hen.pages.dev**. Only opt-in loads can be measured. Visits do not count distinct people.
4. If room usage approaches a cap, remove the rooms setting from the private hosting configuration, rebuild, verify and redeploy the static site. Keep the existing room expiry alarms working. If new room creation must stop immediately, disable that public Worker route. Check cleanup before restoring it. Never upgrade to clear an exhausted quota. For analytics withdrawal at site level remove the analytics setting, republish and disable the dashboard entry.

Check prices again before future changes. The operator must explicitly select any service upgrade. The project includes no billing credentials or upgrade logic.
