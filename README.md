# Photoboob

An English and Russian portrait and motion studio with a curated SFW catalog inspired by Personica. A static browser client and a Cloudflare Worker share one origin. D1 holds accounts, hashed sessions, presets and job history. A private R2 bucket holds completed media and reference photos explicitly saved for variations, temporary Flow inputs and pending outputs. Payment processing is out of scope.

## Run locally

Use Node 24 LTS and npm. From this directory run:

```sh
npm ci
npm run setup
npm run dev
```

Open the URL Wrangler prints. Setup creates a single admin and stores its randomly generated password in `.local/admin.json` with owner-only permissions. Re-running setup preserves that account. New members start with 0 Boob Coins. The admin receives 999 coins once, including on an existing installation. Each new photo, video, dance or variation holds 1 coin before provider work starts. A successful result consumes that coin. A definitive failure releases it. A job waiting for a recoverable or late result keeps its original coin, and recovery uses that same coin. If a disconnected Flow runner never delivers or confirms failure, the scheduled cleanup returns the coin after a 24-hour late-delivery window. Prompt enhancement requires a positive balance and uses the existing daily allowance. Browsing and managing a library are free. Coin purchases are unavailable.

Members have a maximum of three generation attempts and fifteen prompt enhancements per UTC day. Across members, the studio permits fifty generation attempts and two hundred enhancements per UTC day. The admin is exempt from the daily limits and pays the same coin price per generation. Provider credits still apply.

The catalog, sign-in, private presets and account history work without provider credentials. Add the desired keys to a local `.dev.vars` file and restart the Worker:

```dotenv
OPENROUTER_API_KEY=
WIRO_API_KEY=
FLOW_RUNNER_TOKEN=
```

Set the OpenRouter key to enable prompt enhancement. Wiro uses a **simple API key** with access to the selected model. Flow uses a connected runner. Each generation provider receives the reference and applies its own content policy. Uploads accept JPEG or PNG up to 5 MiB. Results are stored privately and require the owner's session. Request only edits you have permission to make. Provider requests transmit the supplied media off-device.

## Using the studio

Use the language selector to switch between English and Russian. Star built-in looks to collect them in Favorites. Your account also has a separate library of custom presets.

In Creations, **Make variation** restores the look, direction and engine settings. The reference stays available during the current browser session. Select the save-reference option before generating to reuse it in a future session. Saved references are private to the account. Select two finished photos to inspect them side by side at the same zoom level.

A Wiro dance estimate uses the measured duration of the selected driving clip at the listed 480p rate. Recovery checks an existing Wiro task or finishes processing an already uploaded Flow result. The connector keeps finished files in a private local outbox until delivery succeeds or the Worker definitively rejects the file. Set `FLOW_OUTBOX_DIR` to override its location. An explicitly requested variation starts a new generation.

### Face swap

Open **Face swap** in the Lookbook and select a source portrait and a target. A JPEG or PNG target runs a face-only replacement. An MP4 target runs a generative person replacement at 720p, requests the original frame rate, and keeps the source audio when present. A video result can change clothing or background detail. Previews and final quality depend on the Wiro model.

Each swap costs one Boob Coin. The studio accepts source portraits and target images up to 5 MiB, target MP4 files up to 10 MiB, and completed photo and video swaps up to 10 MiB and 100 MiB respectively. The authenticated `POST /api/swaps` route sends both files to Wiro. Photoboob saves the output privately in Creations. Repeating a swap requires selecting the inputs again.

## Generation defaults

| Purpose | Service and model | Published price used for selection |
| --- | --- | --- |
| Prompt enhancement | OpenRouter, Google Gemini 2.5 Flash Lite | $0.10 input / $0.40 output per million text tokens |
| Reference-photo edits | Wiro, Google Nano Banana 2 Lite | $0.034 per 1K output |
| Photo face swap | [Wiro Face Swap](https://wiro.ai/models/wiro/face-swap) | About $0.044 per photo, billed by runtime |
| Video identity replacement | [Pruna P-Video Replace](https://wiro.ai/models/pruna/p-video-replace) | $0.03 per second of output at 720p |
| Dance motion transfer | Wiro, Wan2.2 Animate Animation | $0.075 per second at default 480p |
| Short motion clips | Wiro, PixVerse Image-to-Video V6 | $0.35 at 5 seconds, 540p |
| Short motion clips | Wiro, [Kandinsky 6.0 Video Lite](https://wiro.ai/models/kandinskylab/kandinsky-6-0-video-lite/) | $0.08 at 5 seconds, 480p, silent |
| Optional owner-operated connector | Google Flow via gflow, Nano Banana 2 Lite, 2.1 or Pro for photos and Veo Lite for video | Google account usage limits |

These defaults prioritize a low fixed photo cost and support for identity-preserving edits. No comparative image-quality benchmark has been run. Wiro uses the catalog’s driving clip for dance templates when available. Wan transfers the movement and produces silent video. Other motion presets use the scene direction and the uploaded photo.

[OpenRouter pricing](https://openrouter.ai/google/gemini-2.5-flash-lite) · [Wiro photo model](https://wiro.ai/models/google/nano-banana-2-lite) · [Wiro motion transfer](https://wiro.ai/models/wan-ai/wan2-2-animate-animation/) · [Wiro video model](https://wiro.ai/models/pixverse/image-to-video-v6/)

## Connect Google Flow later

For a photo, choose **Flow** in the studio and select **Nano Banana 2 Lite**, **Nano Banana 2.1**, or **Nano Banana Pro**. Lite is the default. Each new Flow photo records the selected model in Creations. Apply local migrations with `npx wrangler d1 migrations apply DB --local` and restart the connector after upgrading. Flow video uses Veo Lite.

On the machine with the signed-in gflow CLI, run `gflow auth login --browser chrome` if needed. Set the same random 32+ character `FLOW_RUNNER_TOKEN` in the Worker and the runner environment. Set `STUDIO_URL` in the runner environment to the studio's HTTPS origin (loopback HTTP works for local testing). Start `npm run flow` from this checkout. The runner makes outbound requests only. It claims one private job at a time and uploads the result to the studio for private storage. A recent runner heartbeat enables the Flow choice. Stop the runner to stop claiming jobs. A lost runner's job expires after an hour without automatically spending credits again. Google account cookies remain on the runner machine.

## Prepare Cloudflare production

Use a GitHub repository with this directory at its root. Every push to `main` runs verification. To release, manually run **Verify and deploy studio** on `main`. To enable subsequent automatic releases on pushes to `main`, set the repository variable `CLOUDFLARE_AUTO_DEPLOY=true`. One-time account setup:

1. Create a D1 database named `portrait-studio` and a private R2 bucket named `portrait-studio-media` in the target account. Keep public bucket access disabled.
2. In the GitHub `production` environment, set secrets `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_D1_ID`, `STUDIO_ADMIN_EMAIL`, `CLOUDFLARE_API_TOKEN` (Workers Scripts Edit, D1 Edit and access to the bound R2 bucket) and `STUDIO_ADMIN_PASSWORD` (12–256 characters).
3. Use `gh secret set NAME --repo kingkej/photoboob --env production` for Worker secrets. Set `OPENROUTER_API_KEY` for prompt enhancement, `WIRO_API_KEY` if using Wiro, and `FLOW_RUNNER_TOKEN` (32 or more characters without whitespace) if using Google Flow. The workflow supplies configured values as encrypted Worker bindings at deploy time. To retire a deployed key, remove it from GitHub and from the Worker’s secrets in Cloudflare.
4. Run the workflow on `main` for the first release. It runs tests and a build, validates settings, applies D1 migrations, provisions the single admin, and publishes the Worker and assets. Changing the admin credentials revokes prior admin sessions. To enable Google Flow on the deployed studio, run a connector pointed at its HTTPS URL with the matching production runner token.

The five-minute cron checks background Wiro jobs, expires stalled jobs, and removes expired sessions and quota counters. Opening a pending job also checks Wiro on demand. Requests to start generations are never automatically replayed after a provider timeout.

## Verification

`npm test` runs an isolated Workers-runtime integration test with D1 and R2. It exercises account isolation, private results, quotas, provider submission, delivery and recovery failures using deterministic provider fixtures. `npm run build` produces a Wrangler dry-run bundle without publishing. For an end-to-end paid-provider check, sign in, select a template, add a permitted JPEG or PNG, generate, and open the completed result in history.
