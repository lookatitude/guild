# Changelog

All notable changes to Guild will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html)
from v1.0.0 onward.

## [Unreleased]

_Entries are generated at the release cut by `scripts/release-changelog.ts`._

## [3.4.0] — 2026-12-07

Guild 3.4.0 moves `.guild/` to layout 3, routes every hook event through one compiled kernel process, puts tool access behind a single authorization table, and gives runs a full lifetime. It adds GitHub Copilot CLI as a beta plugin target (installable; its verified host receipt is still pending, so its public state is unsupported), a compiled installer with a PowerShell entry point, and hybrid knowledge recall with optional team stores.

### Upgrade notes

- **Upgrade the plugin everywhere before anyone commits a layout 3 `.guild/`.** 3.4.0 moves `.guild/` to layout 3. A plugin older than 3.4.0 refuses a layout 3 root (it never down-migrates), so a teammate still on 3.3 is locked out of a repo as soon as the upgraded marker is committed.
- **Preview first.** Run `guild config migrate` (dry run by default) in each root, then `--mode=migrate`. Derived copies of `indexes/`, `index.sqlite` and `hosts/` left under `.guild/` are removed only after `--confirm=v3-legacy-index-leftovers`. `--mode=verify` then reports no pending step. Unknown folders are listed, never moved.
- **What the upgrade changes.** It adds `lifetime`, `knowledge` and `runtime` blocks with defaults to `settings.json` (never `embeddings` or `remote_store`), removes both `current-run-id` pointer files, and removes `loops/`, `workflows/` and any `skill-versions/` tree. Files in those trees that are not a live skill body are copied to `artifacts/legacy/` first.
- **`runtime.bun`** picks the hook runtime: `auto` (Bun when on PATH, else Node), `always` or `never`. `GUILD_HOOK_RUNTIME` still overrides it.

### Added

- **Hook kernel and Guild CLI:** one process per hook event, a runtime floor, CI type-checking, and a fail-closed PreToolUse (PR #353, #354).
- **Authorization table:** actors, resource classes and one evaluator behind a single PreToolUse handler with per-lane ownership; the lead's direct wiki write is denied (PR #364, #366, #371).
- **Run lifetime:** run meta, index, sweep and SessionEnd; a run lock that survives a dead holder; an assignment-gated authority channel for run writes; the run view, intake gate, session runs and node-attached workflow dispatch (PR #357, #361, #363, #377, #378, #379).
- **Layout 3:** project tools, capability reads and workspace inheritance, released as layout 3 with a dry run that reports planned actions (PR #359, #375, #381).
- **Hosts:** GitHub Copilot CLI as a beta plugin target, with hooks observed on Copilot CLI 1.0.120 (darwin-arm64) and no verified host receipt yet; adapter maps v2 with a Codex hook codec; Pi and OpenCode hook shims and Cursor `hooks.json` registration; Antigravity hooks verified live; Kiro, Trae and Rovo Dev documented; the Claude cloud package (PR #356, #360, #367, #368, #376).
- **Installer:** a compiled installer core with `install.ps1`, receipts v2, update and uninstall; clean uninstall on Pi, Antigravity and Codex; Rovo Dev MCP; one render per installer run (PR #358, #362, #383).
- **Knowledge:** the 3.4.0 knowledge core, local vectors for hybrid recall, and optional remote team stores (pgvector, qdrant) (PR #370, #373, #374).

### Fixed

- Layout-upgrade snapshots skip git lock files; four CI flakes removed at their cause; post-intake fixtures bind through the session binding (PR #369, #372, #380).

### Internal

- Sources moved into `src/domains/*` and `src/adapters/{core,<host>}`; `scripts/lib` and `hooks/lib` retired with no forwarders, enforced by layout laws (PR #382, #384–#397).
- CI tests once on `next` and proves the release PR from that push build (PR #352).

## [3.3.0] — 2026-12-01

Composable workflows land, execution traces gain a full lifecycle, and project knowledge tracks its own freshness. This release also fixes every issue open against v3.2.0, including marketplace installs that could not run intake.

### Fixed

- **Marketplace installs work end to end.** Command scripts resolve the installed plugin root without a user env var, and `using-guild` ships as a rendered skill, so `/guild:guild` intake runs on a Claude Code marketplace install (#289, PR #322).
- **Hooks no-op outside a Guild root.** The comms-format-lint PostToolUse hook no longer fails with ENOENT in other repositories (#149, PR #322).
- **Lifecycle gate stays silent on host-injected prompts.** Task notifications, teammate and cross-session messages no longer trigger the gate (#264, PR #320).
- **Learn finalize keeps structure and project identity.** Unmarked structure is carried forward from provenance; orphan domains are dropped (#317, PR #318).
- **Derived indexes leave the repo on layout-2 roots.** Learn writes indexes to the platform cache. Legacy `.guild/indexes` stays readable for one release (#283, PR #323).
- **Codex installs start both Guild MCP servers,** and a CI check keeps each host wiki page's MCP block in sync with the registry (#115, #116, PR #324). Codex PreToolUse blocking is re-confirmed on codex-cli 0.172 (#94).
- **Short provenance author identities are accepted** (PR #319). The installer tests fit the local budget (#259, PR #321). The real-tmux teardown no longer flakes on a draining server (PR #339).

### Added

- **Composable workflows:** a component registry and deterministic compiler, protected paths with source-bound assurance, phase workflow and team composed together, and persisted, bounded invocation state (W01–W04).
- **Execution lifecycle:** logical run and execution identities, a fixed run controller with grants and epoch fencing, worker ingress with attempt ownership, work closure with exclusive follow-up transfer, and P05 host supervision (R01–R05).
- **Trace and analysis:** bounded trace capture with provenance; usage, time and attribution normalized once; versioned run analysis; C9 metric series and a complete project read service (T01–T04).
- **Knowledge freshness:** separate scan and publication owners, conservative invalidation, atomic generation publication, decision and memory propagation, and instrumented recall (K01–K05).
- **Guild Stack v1 to v2:** a reader-only contract checkpoint and reversible migration tooling with a dry-run (A03, A04).

### Notes

- **rovo-dev** stays at `inferred` provenance. Verifying it needs an Atlassian Rovo Dev token (#110).
- **guild-memory now writes when a run is bound.** MCP `wiki_search` records K05 retrieval rows (HMAC-keyed query, no query text by default); `recall --ledger --run-id <id>` reads them back.
- **Host runs capture identity and usage.** `guild-run` drives Claude Code and Codex in JSON mode, so run records carry the native session id, execution identity, and reported usage.
- **The managed Claude launch path resolves the host binary at runtime** and records its digest as evidence instead of pinning one version.
- **The managed launch path (`run.start`, `run.resume`, `run.cancel` through the installed facade) is not qualified yet.** It needs an operator-written candidate authorization before it runs; wrapper host runs are unaffected.
- **Host-smoke receipts** were re-captured for 3.3.0 on the operator box. Seven hosts verified; the rest are honest targets.

## [2.6.0] — 2026-08-07

### Added

- routing: dynamic per-run host and model routing (M0 inspect-only) ([#130](https://github.com/lookatitude/guild/pull/130)) — @lookatitude
- config: register defaults.dispatch.block_unmarked_lanes in the closed schema ([#141](https://github.com/lookatitude/guild/pull/141)) — @lookatitude
- codex: wire PreToolUse deny enforcement and gate the codex-pane bypass on it ([#142](https://github.com/lookatitude/guild/pull/142)) — @lookatitude

### Fixed

- codex-review: restore the cap terminal states next lost in #135 ([#136](https://github.com/lookatitude/guild/pull/136)) — @lookatitude
- dispatch: mark the D5 direct-subagent rung, drop the legacy 300-char fallback ([#140](https://github.com/lookatitude/guild/pull/140)) — @lookatitude
- hooks: PreCompact must emit plain text, not the hookSpecificOutput envelope ([#143](https://github.com/lookatitude/guild/pull/143)) — @lookatitude

### Documentation

- wiki: capture docs-v2-reconciliation-verifies-shipped-code decision (v23x close) ([#95](https://github.com/lookatitude/guild/pull/95)) — @lookatitude

### Internal

- initiatives: archive v23x-deferred-followups — closed, released in v2.4.0 ([#137](https://github.com/lookatitude/guild/pull/137)) — @lookatitude

### Changed

- Fix a real packaging defect, and make suite runs reproducible ([#120](https://github.com/lookatitude/guild/pull/120)) — @lookatitude
- DESIGN (not adopted): one validated placement locator — two rejections, nine P1s, blocked on a missing authority ([#128](https://github.com/lookatitude/guild/pull/128)) — @lookatitude
- Make the codex-skip guard able to tell "ran" from "skipped" ([#134](https://github.com/lookatitude/guild/pull/134)) — @lookatitude
- codex-review: a verdict-less round is not an unsatisfied round ([#135](https://github.com/lookatitude/guild/pull/135)) — @lookatitude

**Full Changelog**: https://github.com/lookatitude/guild/compare/v2.5.0...v2.6.0

## [2.5.0] — 2026-08-02

### Added

- runtime: complete multi-host runtime convergence ([#111](https://github.com/lookatitude/guild/pull/111)) — @lookatitude
- registry: provenance flips for live-verified hosts — github-copilot + opencode (#110) ([#112](https://github.com/lookatitude/guild/pull/112)) — @lookatitude

### Fixed

- update, guild-run: v2.4.0 residuals — signal renders versions; opencode invocation corrected ([#109](https://github.com/lookatitude/guild/pull/109)) — @lookatitude
- codex: git installs now get **working, correctly-scoped** `guild-memory` and `guild-telemetry` MCP servers ([#114](https://github.com/lookatitude/guild/pull/114)) — @lookatitude
- codex: the generated root manifest is version-synced, so `codex plugin list` reports the real installed version ([#131](https://github.com/lookatitude/guild/pull/131)) — @lookatitude

### Documentation

- wiki: v2.4.0 validation record + propagation probe result ([#107](https://github.com/lookatitude/guild/pull/107)) — @lookatitude

### Internal

- initiatives: archive cross-host-release-distribution (closed, released in v2.4.0) ([#113](https://github.com/lookatitude/guild/pull/113)) — @lookatitude

### Changed

- Integrated capability-localization stack — eight branches, four defects that existed only in the combination ([#129](https://github.com/lookatitude/guild/pull/129)) — @lookatitude

### Upgrade notes

**Codex users gain MCP servers — and must pass `cwd`.** A Codex git-ref install
(`codex plugin marketplace add lookatitude/guild --ref main`) now ships working
`guild-memory` (wiki search) and `guild-telemetry` (run query) servers, which no
prior install path delivered. Because Codex launches plugin MCP servers from the
plugin's own installed directory and passes no workspace signal, each tool call
**must include `cwd` set to your project's absolute path**. Without it the call
returns a clear error rather than answering from the wrong project — the servers
refuse to serve Guild's own bundled data. The tool descriptions state this.

Installs made through `install.sh` (local marketplace) still declare no MCP
servers; that path is tracked in
[#115](https://github.com/lookatitude/guild/issues/115).

**Wrapper hosts still on ≤2.3.2** (pi, antigravity, cursor, …) carry a
pre-2.4.0 `guild-run update` that cannot self-update. Run the reinstall path
once — `curl -fsSL https://guildstack.dev/install.sh | bash -s -- --update` —
after which `guild-run update` works normally.

**A note on one commit message.** The squash commit for
[#114](https://github.com/lookatitude/guild/pull/114) on `next` reads
`WIP … BLOCKED on data-root scoping`. That title is stale: it was set while the
PR was paused mid-review and not restored before merge. The scoping issue it
names was *fixed* in that PR, not left open — the work shipped complete and
gate-approved. The commit message could not be corrected without rewriting a
protected channel branch.

**Full Changelog**: https://github.com/lookatitude/guild/compare/v2.4.0...v2.5.0

## [2.4.0] — 2026-07-27

The cross-host release-distribution wave (initiative `cross-host-release-distribution`,
PRs #97–#105): a release now reaches every host class, staleness is signalled on all of
them, and the channel/version machinery is gated rather than prose. Opened by an operator
report of a Codex install silently stuck at 2.2.0 while stable shipped 2.3.2.

### Added

- release: mechanize the rule-8 sync-back with a channel-integrity gate (xhrd-wi-06 / G6) ([#99](https://github.com/lookatitude/guild/pull/99)) — @lookatitude
- update-check: give Codex a staleness signal naming ITS update command (xhrd-wi-04 / G4) ([#102](https://github.com/lookatitude/guild/pull/102)) — @lookatitude
- update: close wi-04/wi-05 remaining scope — all-host signal + native-install receipts; option A: codex is never self-updated; the nested-npm fix that made `guild-run update` work ([#105](https://github.com/lookatitude/guild/pull/105)) — @lookatitude

### Fixed

- release: one canonical version field + wire the inventory drift gate (xhrd-wi-02 / G2) ([#98](https://github.com/lookatitude/guild/pull/98)) — @lookatitude
- install: per-host receipt version + host-native discovery on --update (xhrd-wi-05) ([#103](https://github.com/lookatitude/guild/pull/103)) — @lookatitude

### Documentation

- wiki: host distribution matrix — how a release reaches all 16 hosts (xhrd-wi-01 / G1) ([#97](https://github.com/lookatitude/guild/pull/97)) — @lookatitude
- wiki: G3 deferred on Codex payload parity — remote switch reverted, mechanism recorded (xhrd-wi-03) ([#101](https://github.com/lookatitude/guild/pull/101)) — @lookatitude

### Internal

- release: sync-back v2.3.2 to next ([#100](https://github.com/lookatitude/guild/pull/100)) — @lookatitude

> Changelog note: the generator collected PRs since `v2.3.1` because the `v2.3.2` tag
> sits on `main`'s squash commit, outside `next`'s ancestry — the exact breakage that
> made this release's new merge-commit rule necessary. The v2.3.2 entries were removed
> by hand here; from this release on, tags are reachable from `next` again.

**Full Changelog**: https://github.com/lookatitude/guild/compare/v2.3.2...v2.4.0

## [2.3.2] — 2026-07-25

Closes the declared-deferred backlog of the v2.3.0/v2.3.1 waves (initiative
`v23x-deferred-followups`, 7 grouped goals). Alongside it, the plugin's `docs/`
set is retired in favor of the canonical design set + docs site.

### Added

- dispatch: GUILD_TIER env + structured producer marker; block prompt-only drift ([#85](https://github.com/lookatitude/guild/pull/85)) — @lookatitude
- execute-plan: wire cmux dispatch-receipt CLI + checklist-as-code + envelope/cap contracts ([#86](https://github.com/lookatitude/guild/pull/86)) — @lookatitude
- remote: hook-install preflight + teardown verdict, then remote pane flags; codex precondition documented ([#88](https://github.com/lookatitude/guild/pull/88)) — @lookatitude
- observability: verify-done/reflect consume degradation+tier sinks; trace_summary dispatch parity ([#89](https://github.com/lookatitude/guild/pull/89)) — @lookatitude

### Changed

- docs: the plugin's `docs/` set is **retired**. The public docs are generated from
  the canonical design set (the workspace's `docs/v2/`) + the website, and published
  at [guildstack.dev/docs](https://guildstack.dev/docs); `docs/` now holds only a
  static redirect page and the logo asset. Apart from `README.md`,
  `CONTRIBUTING.md`, and `CHANGELOG.md`, no documentation lives in this repo. — @lookatitude
- docs: the canonical design docs are **no longer numbered** (`docs/v2/03-lifecycle.md`
  → `lifecycle.md`, …). Every citation in this repo is reconciled; reading order was
  never carried by the filenames (the design set's README sequences it explicitly). — @lookatitude

### Fixed

- lifecycle: clear run-id sentinel, write run.yaml gates, per-tool bound ([#83](https://github.com/lookatitude/guild/pull/83)) — @lookatitude
- tooling: reconcile js-yaml pin + count canonical events in trace-summarize ([#84](https://github.com/lookatitude/guild/pull/84)) — @lookatitude
- config: register lean_lead/lifecycle_gate/host_mode in canonical schema ([#87](https://github.com/lookatitude/guild/pull/87)) — @lookatitude

### Removed

- docs: `docs/diagrams/**` (8 diagrams last updated 2026-04-24, depicting the v1
  architecture/lifecycle — superseded by the docs site) and
  `docs/generated/host-support-matrix.md`. — @lookatitude

### Moved

- The specialist roster moved to `.guild/wiki/entities/specialist-roster.md` — it is
  reference knowledge backing the roster-consistency CI gate, not public docs. The
  gate, its tests, and the workflow step follow it. — @lookatitude
- The universal-host P1-L0 foundation contracts ADR addendum moved to
  `.guild/wiki/decisions/` — it is cited as the source spec by six code modules,
  all repointed. — @lookatitude

### Internal

- dispatch-attribution: drop legacy 300-char producer-head parse (marker now universal) ([#90](https://github.com/lookatitude/guild/pull/90)) — @lookatitude

**Full Changelog**: https://github.com/lookatitude/guild/compare/v2.3.1...v2.3.2

## [2.3.1] — 2026-07-23

Patch release: the five run/release-tooling defects surfaced by `guild:reflect`
on the v2.3.0 wave (issues #72–#76) — truthful run summaries, an un-truncated
hooks test reporter, byte-reproducible hook bundles with a CI rail, a changelog
generator that only links real merged PRs, and pane/remote lane dispatches
recorded in the orchestrating run's trace.

### Fixed

- hooks: stop run-trace-close's process.exit from truncating jest's reporter (issue #74) ([#77](https://github.com/lookatitude/guild/pull/77)) — @lookatitude
- telemetry: trace-summarize.ts stops rendering canonical tool_call events as false ERROR rows (issue #73) ([#78](https://github.com/lookatitude/guild/pull/78)) — @lookatitude
- release-changelog: linkify only gh-confirmed merged PRs in window (issue #72) ([#79](https://github.com/lookatitude/guild/pull/79)) — @lookatitude
- hooks: reproducible hook bundles + rebuild-determinism rail (issue #75) ([#80](https://github.com/lookatitude/guild/pull/80)) — @lookatitude
- trace: record pane/remote lane dispatch in the orchestrating run (issue #76) ([#81](https://github.com/lookatitude/guild/pull/81)) — @lookatitude

**Full Changelog**: https://github.com/lookatitude/guild/compare/v2.3.0...v2.3.1

## [2.3.0] — 2026-07-22

Highlights: the **compaction-drift hardening wave** — a forensic analysis of a
39-hour production run (issues #56–#60) showed Guild's behavioral contract
silently evaporating at every `/compact`; this release makes the contract
re-anchor deterministically (SessionStart/PreCompact re-anchor engine) and
converts four prose rules into enforced hooks: backend refuse-don't-fallback,
specialist-identity integrity, model-tier discipline, and lifecycle gating with
a review/verify-done close backstop. Plus: unattended tmux team panes no longer
stall on native permission prompts (#54), documented CLI paths resolve in plain
shells with a CI rail (#36), and the learning-checkpoint entrypoint actually
ships (#55). Also lands the task-cell runtime P0 core and six codex-gated skill
evolutions.

### Added

- task-cell-runtime: P0 runtime core + station composer + specialist identity split + hybrid composition engine (G1–G8) ([#38](https://github.com/lookatitude/guild/pull/38)) — @lookatitude
- skills: evolve guild:learn-onboard — workspace-root tour fallback ([#42](https://github.com/lookatitude/guild/pull/42)) — @lookatitude
- skills: evolve guild:execute-plan — cmux-first dispatch, verified pickup, gated deferral, spine checkpoint ([#43](https://github.com/lookatitude/guild/pull/43)) — @lookatitude
- skills: evolve guild:evolve-skill — codify the six gate-method rules ([#44](https://github.com/lookatitude/guild/pull/44)) — @lookatitude
- skills: evolve fan-out 1 — plan spine declaration, context-assemble ask provenance, learn workspace contract ([#46](https://github.com/lookatitude/guild/pull/46)) — @lookatitude
- docs-sync: fail-closed docs-architecture drift rail + committed host-support matrix with CI gate (CE-1, CE-13) ([#52](https://github.com/lookatitude/guild/pull/52)) — @lookatitude
- hooks: re-anchor engine — re-inject the lead behavioral contract after /compact + resume (root cause of issues #56/#57/#59/#60) ([#64](https://github.com/lookatitude/guild/pull/64)) — @lookatitude
- dispatch: make specialist type-erasure detectable — enforced GUILD_AGENT_DEFINITION contract + dispatch-integrity guard + trace attribution (issue #58) ([#66](https://github.com/lookatitude/guild/pull/66)) — @lookatitude
- hooks: runtime backend-degradation detector for team-mode lanes — refuse-don't-fallback as code + degradation receipts (issue #56) ([#67](https://github.com/lookatitude/guild/pull/67)) — @lookatitude
- hooks: lean-lead inline-shortcut expiry + hands-on-edit Stop-hook guard (issue #57) ([#68](https://github.com/lookatitude/guild/pull/68)) — @lookatitude
- hooks: PreToolUse tier guard — no Guild lane dispatch without an explicit model param + tier_dispatch receipt sink (issue #60) ([#69](https://github.com/lookatitude/guild/pull/69)) — @lookatitude
- hooks: active lifecycle gate + review/verify-done close backstop (issue #59) ([#70](https://github.com/lookatitude/guild/pull/70)) — @lookatitude

### Fixed

- specialists: allow human-requested creation without history ([#37](https://github.com/lookatitude/guild/pull/37)) — @lookatitude
- guards: anchor the live-surface freeze on tree hashes — the commit pin is orphaned by every squash-merge ([#40](https://github.com/lookatitude/guild/pull/40)) — @lookatitude
- hooks: stop bundled CLI guards firing on the hook path (~1,400 tokens/prompt leak) ([#41](https://github.com/lookatitude/guild/pull/41)) — @lookatitude
- tests: re-extract execute-plan into skill-src registry + re-ratify the skills surface ([#45](https://github.com/lookatitude/guild/pull/45)) — @lookatitude
- docs-sync: HTML-aware command-coverage walk + .md pointer retarget + symbol-citation checker ([#47](https://github.com/lookatitude/guild/pull/47)) — @lookatitude
- docs-sync: pinned-surface pointer retarget + host-world staleness, pin re-ratification (CE-9, CE-2) ([#48](https://github.com/lookatitude/guild/pull/48)) — @lookatitude
- plugin: close five verified code defects from the drift campaign (CE-3/4/5/7/8) ([#50](https://github.com/lookatitude/guild/pull/50)) — @lookatitude
- docs-sync: harden the HTML coverage scanner — six false-PASS/false-FAIL classes + token boundaries (CE-16) ([#51](https://github.com/lookatitude/guild/pull/51)) — @lookatitude
- comms-lint: require a real YAML surface before flagging a hand-rolled reader (OD-3) ([#53](https://github.com/lookatitude/guild/pull/53)) — @lookatitude
- resources: real shell fallback for plugin-root expansion in command/skill docs (issue #36) ([#61](https://github.com/lookatitude/guild/pull/61)) — @lookatitude
- scripts: CI rail for plugin-root fallback + description-optimizer v2-layout fix ([#62](https://github.com/lookatitude/guild/pull/62)) — @lookatitude
- hooks: ship the emit-learning-checkpoint CLI entrypoint + packaging rail (issue #55) ([#63](https://github.com/lookatitude/guild/pull/63)) — @lookatitude
- dispatch: thread host permission-mode flags into local tmux Claude panes (issue #54) ([#65](https://github.com/lookatitude/guild/pull/65)) — @lookatitude

### Documentation

- retire the plugin docs set + reconcile docs/v2 references to the unnumbered design set ([#39](https://github.com/lookatitude/guild/pull/39)) — @lookatitude

### Internal

- sync back v2.2.0 release into next ([#32](https://github.com/lookatitude/guild/pull/32)) — @lookatitude
- guards: version-tolerant live-surface freeze — kill the per-release pin re-ratification loop ([#34](https://github.com/lookatitude/guild/pull/34)) — @lookatitude

### Changed

- close + archive plugin-audit-remediation (shipped in v2.2.0) ([#33](https://github.com/lookatitude/guild/pull/33)) — @lookatitude

**Full Changelog**: https://github.com/lookatitude/guild/compare/v2.2.0...v2.3.0

## [2.2.0] — 2026-07-14

Highlights: a channel-aware **update mechanism** (SessionStart update signal,
per-host apply), **consented feedback filing** (deterministic project-vs-plugin
triage → sanitized GitHub issue drafts, human-gated), and the **specialist
template library** — domain specialists now mint into a project's `.guild/agents/`
on demand rather than shipping as host-registered agents. Rounding it out: the
plugin **audit remediation** (47 findings closed across G1–G9) and its follow-ups.

### Added

- update: channel-aware update mechanism — receipts, SessionStart signal, all-host apply ([#21](https://github.com/lookatitude/guild/pull/21)) — @lookatitude
- feedback: project-vs-plugin triage + consented, sanitized GitHub issue filing ([#22](https://github.com/lookatitude/guild/pull/22)) — @lookatitude
- update: AC-7 per-host update capability rows (multi-host honesty) ([#24](https://github.com/lookatitude/guild/pull/24)) — @lookatitude
- specialists: machinery agents vs specialist template library — domain specialists move project-side ([#25](https://github.com/lookatitude/guild/pull/25)) — @lookatitude
- specialists: template-library follow-ups — migrator, host-native projection, template byte rail, persona slots ([#26](https://github.com/lookatitude/guild/pull/26)) — @lookatitude

### Internal

- sync back v2.1.0 release into next ([#23](https://github.com/lookatitude/guild/pull/23)) — @lookatitude
- guards: re-ratify live-surface guard pins to the PR #27 squash commit on next ([#29](https://github.com/lookatitude/guild/pull/29)) — @lookatitude
- host-runtime: retire consumer-free legacy HOST_CAPABILITY_ROWS aggregate ([#30](https://github.com/lookatitude/guild/pull/30)) — @lookatitude

### Changed

- Plugin audit remediation — 47 confirmed findings closed (G1–G9) ([#27](https://github.com/lookatitude/guild/pull/27)) — @lookatitude
- Initiative ledger: plugin-audit-remediation docs leg complete ([#28](https://github.com/lookatitude/guild/pull/28)) — @lookatitude

**Full Changelog**: https://github.com/lookatitude/guild/compare/v2.1.0...v2.2.0

## [2.1.0] — 2026-07-12

Project-local specialists become first-class citizens, and Guild gets a real
release process: a beta channel (`next`), a stable channel (`main`), and this
changelog is now generated from merged PRs at release-cut time.

### Added

- **Release channels + process** ([#19](https://github.com/lookatitude/guild/pull/19)):
  branches are distribution channels — `main` = stable (default installs),
  `next` = beta (`claude plugin marketplace add lookatitude/guild@next`, or
  `install.sh --channel beta`). All feature PRs land on `next`; `main` only
  accepts `release/vX.Y.Z` PRs (enforced by the new `branch-policy` CI gate),
  which auto-tag and publish the GitHub Release on merge. Prerelease tags
  (`-rcN`) publish as GitHub prereleases. New `scripts/release-changelog.ts`
  generates this changelog section from the PRs merged since the last tag.
  Canonical ruleset: `.guild/wiki/standards/release-discipline.md`.
- **Deterministic roster resolution** ([#17](https://github.com/lookatitude/guild/pull/17)):
  `scripts/roster-resolve.ts` is the code-backed D4 enumeration of the
  specialist roster — shipped `plugin/agents/*.md` ∪ project `.guild/agents/*.md`
  (project wins name collisions, `proposed/` excluded, tiers derived from
  frontmatter) — and derives `.guild/{agents,skills}/registry.yaml` as generated
  projections (files stay the source of truth; hand-authored registries are
  never clobbered).

### Changed

- **Project-local specialists are now dispatchable** ([#17](https://github.com/lookatitude/guild/pull/17)):
  team files carry `definition:` + `definition_source:`; a specialist minted
  into `.guild/agents/` dispatches through the definition-path mechanism at its
  own tier, in the same session it was created — the old "degraded, mid-tier,
  restart-first" story is retired. Project skills under `.guild/skills/` are
  now read back by the evolve loop (`findLiveSkillDir` resolves the project
  instance first — the DH-3 gap is closed).

### Fixed

- **Learn: structural onboarding tour preserved** ([#18](https://github.com/lookatitude/guild/pull/18)):
  K-tier knowledge finalization no longer overwrites the structural graph
  nodes, layers, and tour produced by the deep-graph stages; monotonic flow
  weights are validated within linear connected flows only.

**Full Changelog**: https://github.com/lookatitude/guild/compare/v2.0.1...v2.1.0

## [2.0.1] — 2026-07-10

Patch release: fresh installs no longer crash on a missing `js-yaml`
(issue #14, PR #15).

### Fixed

- **Hooks crash on fresh install** (#14): every compiled hook died at load
  with `Cannot resolve js-yaml from plugin scripts roots` and tsx scripts
  crashed with `Cannot find module 'js-yaml'`. `loadYamlApi` now prefers the
  plugin-local vendored copy (a consumer repo's `node_modules` can never
  shadow it), falls back to a literal `require("js-yaml")` that esbuild
  statically inlines into the compiled hook dists (immune to the
  two-plugin-roots problem), and ends with a one-line actionable
  npm-install hint instead of a stack trace.
- **Silent broken renders**: `build-host-packages.ts` fails closed with an
  actionable error when a vendored script runtime dep is missing instead of
  silently emitting packages whose scripts crash; the vendor list is trimmed
  to the real production closure (`js-yaml`, `argparse`).
- **install.sh** materializes the scripts runtime deps
  (`npm ci`/`install --omit=dev`) on the render source root — both the
  checkout and tmp-clone paths — before rendering host packages.
- **bootstrap.sh** self-check prints a one-line actionable warning when the
  scripts runtime deps are missing.
- **Sunset `gemini` host purged** from the hook-leg `defaultResolveHost`
  mirror (latent type error that silently blocked 3 hook test suites).
- **R-DIST rail** now replicates the hooks build's `NODE_PATH`, so the
  dist-sync byte-compare rebuilds bundles the same way the real build does.

## [2.0.0] — 2026-07-07

Guild v2 — the full redesign: one state machine, six phases, specialist
teams, durable knowledge, adversarial review, and a v1→v2 migrator.
The design set is 18 docs, 3-tier-audited 2026-06-11: coverage /
completeness / code-conformance all adversarially gated.

### Added

- **Verified multi-host support (16 canonical hosts)**: Claude Code
  (CLI/Desktop/Web), Codex (CLI/app), Pi, Antigravity, Cursor, GitHub
  Copilot, opencode, Rovo Dev, Kiro/Qoder/Trae (AGENTS-file bound), and
  the Claude.ai connector — all through one host-adapter contract. Honest
  **two-field support model** (presentation `Support` label vs
  receipt-derived `Public State`) with an anti-fraud/regression/floor gate;
  Support labels `Supported` / `Supported (beta)` / `Supported (app)` /
  `Supported (connector)`, no bare "unsupported". Missing capabilities
  degrade to a lesser substrate; the phase still runs and the degradation
  is written to disk.
- **4-layer harness + 9 CI-gated architecture rails** (the plugin
  re-architecture): R-DUP, R-DEP, R-DIST, R-HOST, R-SEC, R-TRACE, R-DECL
  (strict/blocking) plus R-PERF and R-VAC (advisory) — the re-architecture's
  invariants are gated, not just checklisted.
- **Release-tagging automation** at `.github/workflows/release.yml`: a
  `release/v*` → `main` merge creates an annotated tag at the merge commit
  and opens a GitHub Release with the PR body as notes (idempotent,
  shape-checked). `release-discipline.md` rule 7 codifies it; pre-v1.4
  releases backfilled retroactively.
- **Single-verb lifecycle**: `/guild:guild [brief]` plus phase commands
  `init ideate plan build qa ops`, with `--rigor=quick|standard|deep`
  profile expansion, 5 global flags, universal `--dry-run`.
- **Specialist teams**: per-phase team composition (G-team gate, cap 6),
  cost-tiered routing (`cheap|mid|powerful`), ephemeral per-task agents,
  tmux team backend with liveness (tier-scaled idle timeouts,
  heartbeats, failed→dead reaping).
- **Knowledge & memory**: `.guild/wiki/` canonical store with BM25 recall,
  importance grading, ingest similarity + injection probes, harvest →
  reflect promotion path; `guild-memory` + `guild-telemetry` MCP servers.
- **Adversarial review**: the cross-family review broker at seven gates
  (G-init/G-spec/G-plan/G-lane/G-quality/G-operations/G-diagnose) with
  STRONG/WEAK independence stamps, sentinel loops, checksum-bound
  5-condition gate-pass; `--review=local|cross|off`.
- **Quality & Operations phases**: computed release predicate (DI-2),
  runbook classes + safety rails (DI-3), PASS-only `qa` auto-approve token.
- **Initiatives** (opt-in): durable goals owning progress across runs,
  4-axis status, D-gates with release evidence.
- **Security**: capability AND-mask in PreToolUse, forced
  bypassPermissions deny under autonomy modes, 3-stage secrets scrubbing
  (incl. handoffs + provenance), trust-tier recall wrappers, fail-closed
  ingest probe, MCP capability declarations + description pinning,
  append-only security-events log, adversarial eval fixtures.
- **Observability**: `guild.run.v1`/`guild.provenance.v1` run records,
  v1.4 trace events, `/guild:status`, `/guild:stats`, `/guild:dashboard`
  (benchmark UI against the live project), `/guild:audit`.
- **v1→v2 migrator**: `/guild:migrate` (detect → snapshot → convert;
  dry-run default; `--workspace` fan-out) + SessionStart v1 detection +
  gated wiki importance backfill (`--accept-grades`).
- **Codebase understanding**: `learn` pipeline (7-stage script→LLM),
  codebase map, lazy knowledge graph, refresh classifier.
- **Installer**: repo-hosted `install.sh` (host-detecting; primary
  `guildstack.dev/install.sh`, fallback raw.githubusercontent — domain-
  independent by design).

### Changed

- Commands renamed: `/guild:guild-x` → `/guild:x` (namespace stays;
  redundant prefix dropped); `guild-diagnose` → `fix`; team-compose
  folded into `plan`. Full map: `https://guildstack.dev/docs/migration-v1-to-v2`.
- Config: `config.yml` → `.guild/settings.json` (closed keys, 7-source
  inheritance, `--validate` hard-rejects unknown keys).
- Run records: `metadata.json` → `run.yaml` + `provenance.json` (the
  dual-write shim shipped during migration and is retired).

### Removed

- v1 command names (removed names print a redirect and exit non-zero —
  no executing shims; redirect stubs deleted in this release).
- `defaults.agent_team` config alias (`agent_mode` is sole authority).
- `config.yml` back-compat read shim (the migrator converts it instead).

### Deferred to v2.x

The honest deferral list (33 design deferrals + carried followups +
known issues) was included in the v2.0.0 release-PR body. Headlines: composite recall scoring +
labels taxonomy, initiative ledger automation + enum validator, FDC
degradation-signal trace emitters, trace replay tools, per-host
packaging beyond Claude Code (Codex standalone, Gemini, Pi), KB
snapshot/rollback (defense layer 5), SQLite state projections.

## [1.3.0] — 2026-04-27

Closed 4 deferred items from `benchmark/FOLLOWUPS.md` + locked 3
genuinely-deferred items behind ADRs with explicit re-entry triggers.
F3 (manifest signing) withdrawn during brainstorm. Drove through the
full Guild lifecycle (brainstorm → team-compose → plan →
context-assemble → execute-plan → review → verify → reflect) with a
4-specialist team.

### Added

- **F2 — `loop --rollback` action.** New `loopRollback()` in
  `benchmark/src/loop.ts` with `--dry-run` (default) and `--confirm`
  (live, shells out to `git revert <plugin_ref_after>`); M13 path
  allowlist on `--candidate-id`; new `"rolled-back"` manifest state.
  Refuses on non-`completed` state. 12 unit tests + 4 CLI tests +
  1 fast-check property test (200 numRuns × 2 properties).
- **F4 — `auth_identity_hash` URL filter on RunsListPage.**
  `?auth=<7-char-prefix>` filters the visible row set client-side.
  Display-only (no `<input>`); preserves the v1.1 forensic-only
  contract. Backend confirmed end-to-end wire (artifact-importer +
  server.ts LIST projection + types). 3 UI tests pinning filter-off /
  filter-on-matching / filter-on-no-matches.
- **F12 — hook-driven reflect for dev-team work (opt-in).**
  `hooks/maybe-reflect.ts` widens to fire on `SubagentStop` under
  three guards (all must hold): `GUILD_ENABLE_DEVTEAM_REFLECT=1`
  operator opt-in (default off), session has accumulated ≥ 3
  `SubagentStop` events, `.guild/spec/<slug>.md` exists. 6 jest tests
  cover every guard combination.
- **ADR-007 — RSS-cap-not-portable + 80%-WARN runtime helper.**
  Accepts that no portable per-process hard RSS cap exists; recommends
  runtime stderr WARN at 80% of operator-declared
  `GUILD_BENCHMARK_MAX_RSS_KB` env var. Backend implemented per ADR-007
  §Decision §1-§7: `installRssWarnSampler()` sampled at 1Hz, fired
  once per run on first crossing, platform-normalised (macOS bytes
  divided by 1024 → KB; Linux + Windows passthrough). 14 unit tests
  pin the env contract, sampling cadence, line format, once-per-run
  latch, platform branching. Re-entry trigger: cgroups becomes
  portable / multi-platform sandbox primitive emerges /
  OOM-induced data-loss incident reported.
- **ADR-005 — Windows process-group signaling design.** Windows
  analogue of ADR-004's POSIX `process.kill(-pid, SIG)`. Pins
  `taskkill /PID <pid> /T /F`. **Design-only — not implemented.**
  Re-entry trigger: a Windows operator surfaces / Windows CI lands /
  a Windows grandchild-leak incident is reported.
- **ADR-008 — interactive-claude-harness for v2.** Designs the
  PTY-driven `claude` invocation (no `--print`, plugin pre-loaded)
  past the `~30/100` ceiling on raw-model runs.
  Coexists with ADR-006 behind `run_kind` (additive, not
  supersession). **Design-only — not implemented in v1.3.**
  Re-entry trigger: v2 release window opens / an operator case
  requires `events.ndjson` / ≥ 2 operators surface the
  partial-scoring complaint in one cycle.
- Supersession callout in `benchmark/plans/p4-learning-loop-architecture.md §6.1`
  referencing the new `loop --rollback` action.

### Removed

- **F8 — `export-website` deferred subcommand.** Spec is no public
  site in v1; static site at `docs/website/` is hand-curated.
  Removed `commandDeferred("export-website", ...)` from `cli.ts`,
  the `export-website` row from help text, the
  `package.json` script. `cli.test.ts` flipped from "deferred" to
  exit 1 + "Unknown command".

### Withdrawn

- **F3 — manifest cryptographic signing.** User explicit instruction
  during brainstorm: "do not do F3 manifest signing, remove it from
  the plans." Removed from v1.3 scope. FOLLOWUPS.md F3 marked
  WITHDRAWN with verbatim user instruction + re-entry condition
  (multi-operator scenarios emerge).

### Verified

- 377 vitest passed / 2 skipped (was 343 v1.2 → +34).
- 37 hooks jest passed (was 31 v1.2 → +6).
- 60 UI vitest passed (was 57 v1.2 → +3).
- Total **474 tests passing** (was 431 v1.2 → **+43 net**).
- Both typechecks clean.
- Live operator smoke (release-discipline rule 1):
  `smoke-noop status=pass wall_clock_ms=5988`, claude replied
  `smoke-ok` under v1.3 default argv (no wrapper).

## [1.2.0] — 2026-04-27

Closed 6 deferred items from v1.1's `benchmark/FOLLOWUPS.md`.

### Added

- **F1 — `loop --abort` action.** `loopAbort()` in
  `benchmark/src/loop.ts` flips manifest state to `"aborted"`,
  removes the lockfile. Refuses on terminal states (`completed` →
  irreversible, `aborted` → idempotent error). Supports `--dry-run`.
  7 unit tests + 3 CLI argv tests.
- **F5 — Q6/Q7 concurrent-lock + atomic-rename integration tests.**
  The two `it.todo` slots in `loop.security.test.ts` deferred since
  P3 are now real integration tests (3 tests).
  `writeManifestAtomic` newly exported for testing.
- **F9 — cross-`run_kind` comparator warning.**
  `Comparison.kind_mix` field counts raw_model vs guild_lifecycle
  runs per side; CLI emits a WARNING line on cross-kind sets.
  3 unit tests pin pure-kind / cross-kind / mixed-within-side.
- **F13 — subprocess-race property test.**
  `tests/runner.race.property.test.ts`: 6 tests pin the deadlock-free
  contract that v1.1 Bug 2's `awaitStreamEndBounded()` satisfies.
  Random commit timings × event kinds via fast-check.
  `awaitStreamEndBounded` + `STREAM_END_TIMEOUT_MS` exported from
  `runner.ts`.
- **G1 — pre-push hook refusing direct push to main.**
  `.githooks/pre-push` mechanically enforces the no-direct-commits-to-main
  rule from v1.1. Bypass via `GUILD_ALLOW_PUSH_MAIN=1` (logs a loud
  warning). One-time setup: `git config core.hooksPath .githooks`.

### Removed

- **F11 — deprecated `run_id` alias from 409 body.** Server emits
  only `current_run_id` on 409 conflict; v1.1's deprecated `run_id`
  alias removed. Test pins absence explicitly.

### Verified

- 343 → 374 benchmark vitest tests passed (+31 net for v1.2).
- 31 → 37 hooks jest tests passed (+6 net for v1.2).
- 57 → 60 UI vitest tests passed (+3 net for v1.2).
- Both typechecks clean.
- Live `smoke-noop status=pass wall_clock_ms=5456`.

## [1.1.0] — 2026-04-27

> Note: v1.x included a `benchmark/` sub-project (autoresearch-pattern
> benchmark factory) directly in this repo. It has since been extracted
> to the separate `guild-benchmark` repo. The entries below reference
> paths under `benchmark/` as they existed at the time.

Live operator smoke against v1.0.1 surfaced 5 real bugs that the
static audit + 357-test suite missed. v1.1 closes all of them, adds
9 polish-round gaps, lands ADR-006 for the claude v2.x argv pivot,
and turns on the continuous-knowledge discipline so cross-session
continuity actually works.

### Added

- **`benchmark/cases/smoke-noop.yaml`** — minimal live-smoke case
  checked into the repo (60s, haiku tier). Pre-tag smoke target.
- **`benchmark/FOLLOWUPS.md`** — single ledger of 13 deferred items
  with deferred-with-reason rationale + owner.
- **`Score.run_kind: "raw_model" | "guild_lifecycle"`** annotation —
  partial scoring on raw-`claude --print` runs is now interpretable.
- **`auth_identity_hash` UI badge** on `RunDetailPage` — 7-char
  prefix display when present (forensic-only contract).
- **`Comparison.skipped_runs[]`** — comparator surfaces unscored
  runs in the comparison artifact + CLI WARNING line.
- **Guild self-evolution layer (off-tree, on-disk).** `.guild/wiki/`
  populated with 9 ADR-lite decisions, 2 standards
  (release-discipline, live-smoke-checklist), 1 recipe
  (run-benchmark-live), 1 reflection (`.guild/reflections/v1.1-fix-pack.md`),
  index.md + log.md. Two new auto-memory entries
  (feedback_release_discipline, feedback_continuous_knowledge).
- **`benchmark/plans/adr-006-runner-prompt-via-stdin.md`** — full
  decision documenting the claude v2.x argv pivot, options scored,
  P3 invariants preserved-via-new-mechanism, verification trail.
- **CLAUDE.md "Continuous knowledge" section** — codifies the
  three-trigger discipline (decision capture in real time, manual
  reflection after major work, user-gated promotion).

### Fixed

- **Bug 1 — `GUILD_BENCHMARK_LIVE` was never read.** Doc-promised
  cost-discipline gate was advisory only; runner now refuses to spawn
  unless the env var is exactly `"1"`. Tests pin gate-unset (rejects),
  gate-`"true"` (rejects — common operator mistake), gate-`"1"`
  (passes), `--dry-run` bypass.
- **Bug 2 — `spawnAndWait` deadlock on fast/empty stdio.**
  `awaitStreamEndBounded()` returns immediately when stream is
  already-ended; otherwise listens for `"end"`/`"close"`/`"error"`
  with a 5s safety timeout. Applied at both await sites
  (post-exit drain + redactor finally).
- **Bug 3 — claude v2.x rejects `--output-format stream-json`
  without `--verbose`.** Dropped from default; operators opt back in
  via `GUILD_BENCHMARK_ARGV_TEMPLATE`.
- **Bug 4 — `--model` never passed to spawned claude.**
  `buildArgv()` reads `model_ref.default` and injects
  `--model <name>` into the default argv. ARGV_TEMPLATE gains
  `${MODEL}` placeholder.
- **Bug 5 — claude v2.x rejects `--prompt-file` / `--workdir`
  (ADR-006).** Default argv pivots to
  `claude --print --add-dir <ws> [--model <name>]` with prompt piped
  via stdin. P3 invariants preserved (prompt never in argv,
  `shell: false`, ADR-003 fresh-fixture clone, ADR-004 process-group
  signaling all unchanged). `stdio` becomes `["pipe", "pipe", "pipe"]`.
- **README §10 stale prose** — updated to reflect v1.1 default
  (`--add-dir`, prompt via stdin, `--model` injected).
- **409 contract mismatch** — server returned `run_id`; UI read
  `current_run_id`. v1.1 emits both (canonical `current_run_id` +
  legacy `run_id` alias for one release; alias stripped in v1.2).
- **Stale `_benchmark-prompt.txt` write** on every run — runner now
  only writes the file when ARGV_TEMPLATE references `${PROMPT_FILE}`.
- **CLAUDE.md "agents not yet populated" stale line** — updated to
  reflect the 14 shipping specialists.

### Changed

- **No-direct-commits-to-main discipline.** v1.1 was originally
  direct-pushed and force-pushed back to enforce the rule
  retroactively. Codified in CLAUDE.md "Branch + PR discipline" and
  `.guild/wiki/standards/release-discipline.md` rule 6.

## [1.0.1] — 2026-04-25

Patch release for the public install path after launch.

### Changed

- **Install instructions now use the Claude CLI form** on the landing page and
  README: `claude plugin marketplace add lookatitude/guild`, followed by
  `claude plugin marketplace update guild`, then
  `claude plugin install guild@guild`.

### Fixed

- **Marketplace manifest validation.** Removed unsupported marketplace/plugin
  metadata keys rejected by the Claude Code plugin schema and added the missing
  marketplace description.
- **Agent and command frontmatter parsing.** Quoted long YAML descriptions
  across bundled agents and commands so Claude Code loads their metadata instead
  of silently dropping malformed frontmatter.
- **Install smoke test.** Verified a clean temporary install can add the Guild
  marketplace, update it, and install `guild@guild` with project scope.

## [1.0.0] — 2026-04-25

First stable v1 release. Drops the `-beta` suffix after four iterations
(beta1 → beta4) of pre-flight fixes, install-validator round-trips, and a
live autonomous end-to-end run.

### Added

- **Project contact email** — `guild@lookatitude.com` recorded in
  `plugin.json.author` and `marketplace.json` (owner + plugin author).
- **End-to-end demo story doc** — source material for the website demo
  section: brief, 3-layer harness, install-time fixes, 9-stage live
  run with full receipts.
- **5 forked T4 fallback methodology skills** — `guild:tdd`,
  `guild:systematic-debug`, `guild:worktrees`, `guild:request-review`,
  `guild:finish-branch` under `skills/fallback/`. Each is forked
  from the corresponding `superpowers:*` skill at v5.0.7 (MIT,
  © 2025 Jesse Vincent), with attribution at
  `skills/fallback/<name>/LICENSE-attribution.md` and adapted
  cross-references that point at Guild's own meta + fallback skills.
  Guild now ships self-contained — the superpowers plugin is no
  longer a runtime dependency. Implements the original §5 forking
  intent that v1.0.0-beta1 deferred.
- **Self-audit report** — first run of the static-analysis checks
  documented in `commands/guild-audit.md`. Verdict: PASS, zero
  blockers.
- **Landing-page social/SEO assets** — Open Graph + Twitter Card meta
  tags, canonical URL, theme color, and a full favicon/manifest set
  (`og-image.png`, `twitter-card.png`, `apple-touch-icon.png`,
  `favicon.svg`, `favicon-32.png`, `favicon-64.png`, `site.webmanifest`,
  source SVGs) under `docs/assets/`.
- **Marketplace listing copy** at `docs/plugin-marketplace-copy.md` —
  plugin description + example use cases for the community-listing
  submission.

### Changed

- **§5 forking policy flipped** from REFERENCE to FORK. Updated skill taxonomy T4 description.
- **Skill count** in README: was 67 (1 + 13 + 3 + 0 + 50), now
  **72** (1 + 13 + 3 + **5** + 50).
- **90 citation rewrites** across 21 files: every `superpowers:*`
  reference (excluding upstream-attribution lines under
  `skills/fallback/*/LICENSE-attribution.md` and SKILL.md frontmatter)
  now points at the Guild equivalent — `guild:tdd`, `guild:plan`,
  `guild:verify-done`, etc.

### Fixed

- **README install instructions.** Namespace was `miguelp/guild` (wrong);
  now `lookatitude/guild`. Added the missing `/plugin marketplace add`
  prerequisite. Updated stale "MCP servers require `npm install`"
  copy — they ship pre-bundled in beta3+.
- **Landing-page GitHub link** repointed `miguelp/guild` → `lookatitude/guild`.

## [1.0.0-beta4] — 2026-04-24

### Fixed

- **Hook + MCP path resolution.** Relative paths in `hooks/hooks.json`
  and `.mcp.json` were being resolved against the user's cwd, not the
  plugin root, causing `bash: hooks/check-skill-coverage.sh: No such
  file or directory` and `Cannot find module
  '/<user-cwd>/hooks/maybe-reflect.ts'` on first launch. Every hook
  command and MCP arg now prefixes `${CLAUDE_PLUGIN_ROOT}` (Claude Code
  substitutes at spawn time).
- **Hook scripts bundled.** All 5 TypeScript hooks now ship as
  self-contained CJS bundles under `hooks/dist/` and
  `hooks/agent-team/dist/` (built with esbuild, target `node18`). They
  run under plain `node` — no `tsx` fetch, no npm-registry hit, no
  runtime dep resolution on first session.
- **Bootstrap banner copy.** `hooks/bootstrap.sh` no longer tells users
  to `npm install` the MCP servers; they ship pre-bundled.

### Validated

- **Live autonomous E2E.** `claude --plugin-dir … --allow-dangerously-skip-permissions
  -p <brief>` against the URL-shortener brief: all 9 lifecycle stages
  green (brainstorm → team-compose → plan → context-assemble →
  execute-plan → review → verify-done → reflect), `npm test` 8/8 pass,
  live `curl` against booted server returns 201/302/401/200 as
  designed. Reflection stage proposed a real `guild:plan` improvement
  (architect-design vs deliverables-list silent drift).

## [1.0.0-beta3] — 2026-04-24

### Added

- **GitHub Pages workflow** — `.github/workflows/pages.yml` deploys the
  website at `docs/website/` to
  `https://lookatitude.github.io/guild/` on every push to `main` that
  touches `docs/website/`, `docs/assets/`, or `docs/diagrams/`.
  Landing-page asset refs flattened from `../assets/` / `../diagrams/`
  to `assets/` / `diagrams/` so the deploy-time staging dir resolves
  them correctly.
- **Plugin homepage bumped** from `github.com/lookatitude/guild` to
  `https://lookatitude.github.io/guild/` in `plugin.json`.
- **Pre-flight test harness** at `guild-test-urlshortener/harness/run-tests.sh`
  (separate workspace, symlinks `.claude/plugins/guild` → the Guild repo).
  14 checks across 3 layers: plugin manifest resolution, hook-script smoke,
  MCP-server JSON-RPC handshake. Full green on first run.
- **E2E test report** — what the harness covers, what it doesn't
  (live `/guild` dispatch still requires a user-initiated Claude Code
  session), how to reproduce.

### Fixed

Validator + loader bugs surfaced by a real `/plugin install`:

- **`plugin.json.repository` and `.bugs`.** Validator rejects object
  shapes (`{type, url}`); both flattened to plain URL strings.
- **`hooks/hooks.json` shape.** Validator expects all hook events
  wrapped under a top-level `"hooks":` key; was previously flat.
- **`plugin.json.hooks` + `.mcpServers` redundancy.** Plugin loader
  auto-discovers `hooks/hooks.json` and `.mcp.json`; explicit refs in
  `plugin.json` triggered duplicate-load errors. Both fields removed.
- **MCP servers bundled with esbuild.** `mcp-servers/{guild-memory,guild-telemetry}/dist/index.js`
  ships as self-contained CJS. First run no longer triggers `npx -y tsx`
  (which exceeded the MCP startup timeout fetching `tsx` over the network).

## [1.0.0-beta2] — 2026-04-24

### Fixed

- **Unified run-id convention across all 6 writers.** `capture-telemetry.ts`
  and `maybe-reflect.ts` now prefix `session_id` with `run-` to match the
  agent-team hooks. `scripts/agent-team-launcher.ts` mints
  `run-<iso-timestamp>` and exports it as `GUILD_RUN_ID` into each tmux
  pane so hooks inside the spawned Claude Code instances converge on the
  launcher's session-manifest path.
- **`team.yaml` schema alignment.** The dogfood `team.yaml` now
  matches the canonical shape documented in
  `skills/meta/team-compose/SKILL.md` and parsed by
  `scripts/agent-team-launcher.ts` (`- name:`, `depends-on:`,
  `implied-by:`). The launcher rejected the earlier out-of-schema file.
- **Agent-team launcher prompts enriched.** Orchestrator pane now
  receives spec / team / plan / context / handoffs paths explicitly.
  Teammate panes receive their context-bundle path, handoff-receipt
  path, and the §9.1 ambient-context caveat. Addresses the
  docs-vs-code gap flagged in the v1 final review (§15.2 risk mitigation).

## [1.0.0-beta1] — 2026-04-24

First public beta. Structurally complete across all 7 plan phases.

### Added

- **13 shipping specialist subagents** across engineering
  (`architect`, `backend`, `researcher`, `devops`, `qa`, `mobile`,
  `security`), content (`copywriter`, `technical-writer`,
  `social-media`, `seo`), and commercial (`marketing`, `sales`)
  groups — each with pushy `TRIGGER` / `DO NOT TRIGGER` clauses and
  scoped T5 skills.
- **67 skills** total: 1 T1 core (`guild-principles`), 13 T2 meta
  (brainstorm, team-compose, plan, context-assemble, execute-plan,
  review, verify-done, decisions, reflect, evolve-skill,
  create-specialist, rollback-skill, audit), 3 T3 knowledge
  (wiki-ingest, wiki-query, wiki-lint), 50 T5 specialist skills
  (2–5 per specialist).
- **7 slash commands** — `/guild`, `/guild:team`,
  `/guild:wiki`, `/guild:evolve`, `/guild:rollback`, `/guild:stats`,
  `/guild:audit`.
- **8 Claude Code hook events wired** — `SessionStart`,
  `UserPromptSubmit`, `PostToolUse`, `SubagentStop`, `Stop`,
  `TaskCreated`, `TaskCompleted`, `TeammateIdle`.
- **6 tooling scripts** — `scripts/trace-summarize.ts`,
  `evolve-loop.ts`, `flip-report.ts`, `shadow-mode.ts`,
  `description-optimizer.ts`, `rollback-walker.ts`.
- **Agent-team tmux launcher** — `scripts/agent-team-launcher.ts`
  for the opt-in peer-to-peer backend (§7.3). Safety-gated against
  nested tmux, session collision, and wrong backend type.
- **2 optional stdio MCP servers** — `mcp-servers/guild-memory/`
  (BM25 wiki search for 200+ pages) and
  `mcp-servers/guild-telemetry/` (trace query over `.guild/runs/`).
- **5 user-facing docs** under `docs/` plus README.
- **165 tests** across 5 suites (hooks 31 + scripts 76 + tests 32 +
  guild-memory 13 + guild-telemetry 13).
- **8 phase gates** (P0–P7) with audit receipts.

### Known limitations

- A live `/guild` end-to-end run against a real consuming repo
  has not been performed.
- MCP servers require a one-time `npm install` per server
  (documented in README and bootstrap banner).
- Windows support is untested; macOS + Linux expected to work.
- `skills/fallback/` is intentionally empty per §5 REFERENCE policy
  in beta1 (Guild cited `superpowers:*` skills directly rather than
  forking). Flipped to FORK in [Unreleased] — see entry above.

### Compatibility

- Requires Claude Code with plugin support.
- Agent-team backend requires `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`
  and an available `tmux` binary.
- MCP servers require Node 18+ and a one-time `npm install`.

[Unreleased]: https://github.com/lookatitude/guild/compare/v1.3.0...HEAD
[1.3.0]: https://github.com/lookatitude/guild/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/lookatitude/guild/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/lookatitude/guild/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/lookatitude/guild/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/lookatitude/guild/compare/v1.0.0-beta4...v1.0.0
[1.0.0-beta4]: https://github.com/lookatitude/guild/compare/v1.0.0-beta3...v1.0.0-beta4
[1.0.0-beta3]: https://github.com/lookatitude/guild/compare/v1.0.0-beta2...v1.0.0-beta3
[1.0.0-beta2]: https://github.com/lookatitude/guild/compare/v1.0.0-beta1...v1.0.0-beta2
[1.0.0-beta1]: https://github.com/lookatitude/guild/releases/tag/v1.0.0-beta1
