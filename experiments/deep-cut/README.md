# Deep Cut — private review candidate

A new, independent rare-answer game inspired by the *mechanic* of open-answer rarity trivia, not a copy of any site's code, assets or branding. Working name is provisional.

## Acceptance

- Creator creates 3–7 open-text questions about themself with accepted answers, aliases, and fixed point tiers (10/30/60/100).
- A friend opens the unlisted play URL without signing in; the creator retains a separate edit/revoke capability. No public directory.
- Server validates and scores sequential attempts, records completion and leaderboard; no secret or full answer key in the public play response.
- 25-second round timer (or accessible no-timer setting), with retry/error handling and a usable mobile interface.
- AI suggestions generic by default and optional synonym validation of creator-approved answers only. The AI cannot invent facts or choose point values.
- Free-only Cloudflare service plan; no paid fallback, no provider API key in source or browser, no payments or billing changes.
- Private local preview and reproducible tests before integration into the portfolio; no production changes in this candidate.

## Run (local only)

Node.js 24 or later. No packages or credentials are required for the synthetic local preview.

```sh
npm test
npm run preview
# Visit http://127.0.0.1:4173/quiz/
```

The preview binds only to localhost, uses SQLite (in-memory by default) and has actual AI disabled. Set `PREVIEW_DB` to a new private SQLite path if persistent **synthetic-only** local runs are wanted. Do not paste real personal data in this review.

## Deployment design, not deployed here

Use a standalone Cloudflare Worker, D1 database and direct Workers AI binding. Keep the account on Workers Free, deploy only free-eligible stateless models, and configure no paid AI Gateway or paid models. A binding gives the Worker access without keeping or asking for an API key in the browser or Keychain. The sample Worker configuration contains a placeholder D1 database ID and defaults AI off. The owner must verify the exact plan, model license, end-user privacy notice, live rate limits, domain and secret-free bindings before turning AI on. Never switch plans as a workaround for quota errors.

The current portfolio is Astro/static. Prefer a link to a dedicated `quiz.nmapaye.com` or an isolated `/quiz/` route only after reviewing the portfolio host and DNS routing. The preview does not assume the existing host supports a dynamic backend. Preserve the existing portfolio and deployment; do not replace DNS, existing assets, or deployment configuration. Confirm target URL with Nathaniel before a public launch. No public deploy is authorized by this artifact.

Cloudflare official references (checked Dec 23, 2026):
- https://developers.cloudflare.com/workers-ai/platform/pricing/ — 10,000 neurons/day on Workers Free, quota exhaustion fails rather than charging overage.
- https://developers.cloudflare.com/workers-ai/platform/data-usage/ — model inference retention and training policy; model-specific licenses and limited exceptions still need review.
- https://developers.cloudflare.com/d1/platform/pricing/ — Free daily quotas and storage.
- https://developers.cloudflare.com/workers/platform/limits/ — Free request and CPU limits.
- https://www.cloudflare.com/terms/ — obtain rights and permissions to process shared content; protect credentials.

Safety: unlisted links are not private authentication. A recipient can forward them. Display names and quiz prompts are visible to link holders. Store minimal data, disallow sensitive personal details, avoid analytics/request payload logs, and provide revoke/delete capability and a retention policy before release. Use explicit creator/player consent for optional AI; call only with minimum content, not identifying data. No third-party profiles, external URLs, credentials or confidential data in prompts. Review applicable laws and audience requirements before public publishing.

## Review status and usage limits

The optional inference model is pinned to Cloudflare-hosted IBM Granite 4.0 H Micro (`@cf/ibm-granite/granite-4.0-h-micro`). Its published model page is https://developers.cloudflare.com/workers-ai/models/granite-4.0-h-micro/ . Availability can change; no remote call has been made. The project requires separate verification of the model license and Cloudflare AI Acceptable Use Policy before activation. Do not use remote dev mode with real inference for a private synthetic test.

The app caps AI at 100 attempts/day (UTC), reserving a slot atomically before every inference attempt, including errors. This is a stricter app cap than the account's published daily free compute allowance; it is not an enforceable account-level spending limit. Only the confirmed Workers Free account prevents paid overages. No billing activation, paid model, AI Gateway, alternative provider, or automatic upgrade is permitted. Optional AI matching requires the creator and player to individually opt in, and the creator can revoke that permission for existing attempts. AI chooses only an existing accepted answer; it cannot assign a tier. It can nevertheless make a semantic mistake or be subject to prompt injection: keep disabled until live model accuracy, policy and abuse protections are verified. Generic templates and deterministic alias matching work without AI.

Creator links expire for ordinary play 30 days after creation. Expired records are hidden, and authenticated revocation still works. Physical cleanup is bounded and triggered by new quiz creation; this is not guaranteed immediately on expiry. Before launch, establish a scheduled, tested retention purge and abuse-report workflow. Guest creation and play are anonymous; global and per-quiz quotas limit shared capacity but are not a complete anti-abuse strategy. A real public service needs per-actor/edge abuse safeguards without storing raw identifying data. Distinguish a quota from security and avoid a paid upgrade when the cap is reached.

## Future connection to nmapaye.com

The inspected portfolio baseline is commit 7ec8469205a24f70d6b8aed1bbfa6e65d5392c8e, an Astro static site. This source belongs in an isolated review directory, not in the live static build. A route/link should be added only after confirming the Worker hostname and whether Nathan chooses /quiz or quiz.nmapaye.com. Use the existing portfolio design for its link/entry card, without altering homepage layout, SEO or motion. The game itself has its own original styling. Keep secrets and owner recovery links out of the portfolio repository, logs, CI, and screenshots.

## Verification receipt

- Local Node 24: 17/17 tests (16 backend + one integrated actual-frontend DOM fixture), including stale GET→edit→snapshot, exact reachable score, concurrent duplicate inference/score claim, quota denial, expiry and owner revoke, both consent flags, malformed input, semantic aliases, AI-unavailable fallback.
- Actual HTTP entry point passed create/play/alias scoring/duplicate/leaderboard/edit authorization/revoke, with AI off and in-memory SQLite.
- Real Chrom­ium desktop (1440×1000) and mobile viewport (390×844) passed an actual browser-driven anonymous create and share, fresh guest play, 130/300 score and leaderboard, revoke, invalid link, no JS errors or horizontal overflow. PNGs in QA use fictional data and mask local share capabilities; they are not a physical iPhone or Cloudflare deployment.
- The free-only provider and native D1, remote model latency/quality, account controls, domain routing, and release-level abuse/reporting/privacy retention remain unverified. No real inference or production data. Browser test needs a locally available Chromium and Playwright, not an API key.

Run browser check with a local preview running: `CHROMIUM_EXECUTABLE=/path/to/chromium python3 verify-ui.py`. Run HTTP check with the same local preview: `npm run test:http`.

Per-quiz play reservation occurs before the global play reservation; rejected over-cap attempts cannot drain unrelated quizzes' global allowance. If the global allowance is already full, the per-quiz reservation is consumed conservatively even though no play is started. This is acceptable for this review prototype; it does not replace edge-level abuse prevention.
