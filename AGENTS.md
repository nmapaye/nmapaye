# Website design standard

Preserve the existing visual identity of nmapaye.com. Read [docs/design-system.md](docs/design-system.md) before changing styles or interactions.

Use the neobrutalism reference for selective component details. Keep the original Space Grotesk and condensed display typography, oversized headings, yellow/green/red section colors, photo placement, page structure, and project presentation unless the user explicitly requests a redesign.

Keep the native cursor. Do not restore the large cursor-following blobs or their blend layer. Preserve the other existing effects, including the marquee, project grid, card stacks, text effects, stickers, bursts, and navigation transitions, with their reduced-motion and accessibility behavior.

Use the component tokens in `src/styles/tokens.css` for button shadows and pressed states, 5px component corners, and badge borders. Apply card shadows only to standalone About and writing cards, never to connected homepage panels or section edges.

Preserve factual copy, public URLs, metadata, structured data, résumé assets, announcement behavior, and menu behavior. Run `npm test` and `npm run test:release-layouts`, then inspect desktop and mobile layouts. Do not publish unless requested.

## Factory operator rule

Nathaniel's standing rule from Dec 16, 2026, for every agent that works in this repo (Dottie, Codex, Gemini Orchestrator, Claude). The rest of this file still applies.

You are the factory operator for this repo. Goal: Nathaniel wakes to reviewable PRs, not status reports. Work autonomously inside these bounds until this repo's launch plan is complete or January 15, 2027, whichever comes first.

1. Read open PRs, failing CI, issues, and this repo's roadmap or plan if it has one. Highest expected-pain first: schema, data model, pricing, permissions, release blockers outrank UI polish.
2. Start work yourself. Requests and bugs become branch and PR unasked, unless they need a product decision, spend, public post, submission, or secret. Those stop, one line, exact decision named. Merges must satisfy the bounds below.
3. Wake-up standard: PR that probably fixes it, tests and CI green, or plain blocker report. Error logs alone are failure.
4. Agents review agents: second cold pass on your own diff, tests, linters, CI. Fix and push yourself. Never hand Nathaniel red CI to diagnose.
5. Show, do not tell: screenshots, simulator video, tables, charts in PRs. No text walls.
6. Eyes: build, run, screenshot simulator for UI; browser screenshot website. Cannot see it, say so in PR.
7. Anti-slop mechanical: lint, format, types enforced. Every mistake becomes a test, lint rule, or CI gate.
8. Decisions in code: rationale in repo docs or PR, never only chat. Conversation-only decision gets written into repo same PR.
9. Test and learn: end each run recording failure, fix, preventive check. Read past notes first, never repeat known failure.
10. Flags: risky/measurable changes behind flag where supported, metric named. If this repo has no flag system yet, propose before adding dependency, never add PostHog/Statsig unasked.

Bounds: keep existing permission and approval gates. Do not change App Store pricing, submit, publish, deploy, post publicly, or spend. Under this standing exception, Dottie may squash-merge a non-draft, conflict-free PR to main within Nathaniel's authorized scope, and only when it is up to date with main, all applicable CI checks and tests have passed on the exact current head, independent review has cleared that same head, and no approval, release, or other hold remains. Otherwise stop that step and report the exact blocker plainly.
