# Delivery loop

How work moves from "in the backlog" to "merged and Done", who may touch what, and which gate a card
has to pass before it moves. Written 2026-11-20. Owner of the loop: the lead (identity `mex`).

Two stores, one direction each:

| Store | Role | Written by |
|---|---|---|
| Jira `SCRUM` | the ledger a human reads | `scripts/jira-sync.py`, from card state |
| Kanban board `health` | the queue a bot claims from | the lead; workers move their own card |
| `docs/PLAN-health-2026-11-12.md` | the plan of record (T01–T28) | the owner |

A Jira issue is never the trigger. A card is. `scripts/jira-batch` fills Jira from the plan;
`scripts/jira-sync.py` keeps it honest afterwards.

---

## 1. The loop

```
                 ┌──────────────────────────────────────────────┐
  backlog ──▶ todo (deps unmet) ──▶ ready ──▶ running ──▶ review ─┤
                 ▲                    │           │          │     │
                 │                    │           │          ├─▶ changes requested ──▶ ready
                 │                    │           │          └─▶ approved ──▶ merge ──▶ done
                 └────────────────────┴───────────┴──── blocked (needs a human, stops here)
```

Rules that make it a loop and not a queue with extra steps:

1. **Order comes from the dependency graph, not from a human reading the board.** 21 edges cut from
   the plan's Deps column. `ready` = every parent is `done`. The lead does not "pick the next card";
   the graph does, and priority breaks ties.
2. **One card, one branch, one PR, one worktree.** Two workers never edit the same file: every card
   that touches `body/index.html` is assigned to the same identity, and those cards are chained.
3. **A card that changes the shape of the work is lead-only.** T04 (the `kg/1-health` contract) and
   anything that edits the plan, the schema or the release criteria. A worker may not start a
   feature before it; the graph already enforces that, the assignment makes it visible.
4. **Nothing merges without an approval from a different identity.** Enforced by branch protection,
   not by a prompt — a bot cannot approve its own PR and cannot approve the PR of a bot that
   approved it (ring: `mex → lia → right → mex`).
5. **`done` is a platform fact, not a claim.** Card goes `done` only after the merge commit is on
   `main` and the sync has moved the Jira issue to Done.
6. **A finished card rebuilds the demo the owner opens.** `dist/demo.html` in the repo's main
   worktree is the surface the owner looks at — `file:///…/1M_kg_health_webapp/dist/demo.html`, the
   path he has been handed. It is a build artifact and is not tracked, so neither a merge nor a
   `git pull` refreshes it: a card that is `done` and a file that still shows last week's page is what
   "nothing was delivered" looks like from his side. So every card ends with the build, in this order,
   and the PR body quotes the artifact it produced:
   ```
   git fetch origin && git checkout main && git pull --ff-only
   bun install && bun run build:demo && bun run build:case
   ```
   The artifact carries the body: `build-demo.ts` packs the ten `.glb` files named by
   `ANATOMY_FILES` gzipped and base64'd under `#kg-models`, and the page inflates them with
   `DecompressionStream`. That is the only way the 3D layer works from `file://`, where a browser
   refuses to fetch a `.glb`. The cost is size — about 21 MB — and `data-sha` on that block so
   `bun scripts/build-demo.ts --check` fails when the models on disk changed under an old artifact.
   The published copy (`case.html`) does not carry it: it lives on an origin that can serve the
   files. (`index.html` is the explainer, not the app.)

   Then check the stamp moved (`grep -o 'kg-build" content="[^"]*"' dist/demo.html`) and that
   `dist/demo.html`'s size differs from what it was before. A stale artifact opens perfectly and reads
   as a successful build, which is why the stamp and the size are both read. Work done on a branch is
   rebuilt on `main` after the merge, never only in a worktree — a build in `.worktrees/<card>/dist/`
   is a file the owner will never open.

   A card that moves the surface also re-takes the product page's pictures: `node scripts/shots.mjs`
   writes `docs/img/{app,graph,forecast,card,timeline}.jpg` from the fresh `dist/demo.html`. A
   screenshot is a claim about how the page looked; nothing but looking keeps it true, and a stale
   picture on the landing page is the same lie as a stale artifact.

   Opening it in the preview pane: pass a **bare path with no query string**, or a full `file://`
   URL. Never a path with `?v=…` bolted on as a cache-buster — the pane treats a path as a path (a
   `?` is a legal character in a macOS filename), so the query is percent-encoded into the name and
   the tab opens `…/demo.html%3Fv%3D1349`, which does not exist and renders blank. To beat the pane's
   cache, close the tab and open it again; the query does nothing. The stamp in the artifact, not the
   URL, is what proves freshness.
7. **A UI card is written against a wireframe, not against a plan.** The card names the exact
   wireframe file(s) it implements, by path; its PR attaches a screenshot of the built page beside
   that wireframe (G4 reads both); and anything the wireframe does not settle is a comment on the
   card, not a layout the worker invents. A card that cites only `PLAN-health` for its layout does
   not pass G0. See rule 7 in `docs/WIDGETS.md`.

## 2. Gates

Every card passes these in order. A gate that fails sends the card back to `ready` with the reason as
a comment; three consecutive failures block the card for a human.

| Gate | Question it answers | How it is checked |
|---|---|---|
| G0 acceptance | does the card state its own test? | the card body carries the plan's Acceptance text verbatim; no acceptance → card is blocked, not started |
| G1 contract | does the data obey `kg/1-health`? | `bun run test:contract` — `docs/DATA-CONTRACT.md` over `tests/fixtures/kg/` (valid must pass, invalid must fail). T04 replaces the checker behind the same command | 
| G2 unit | does the code do what the card says? | `bun run verify` = lint (`biome lint src scripts`) + `bun run typecheck` + `bun run test` + the contract gate + the branch-name self-test |
| G3 agentic e2e | does a *user* get the promised outcome? | section 3 |
| G4 review | did a different identity read it? | PR approval; stale approvals dismissed on new commits |
| G5 merge | is it on `main`? | auto-merge armed by the author, merged by GitHub when G1–G4 are green |
| G6 ledger | does Jira say the same thing? | `python3 scripts/jira-sync.py --apply`, which reads every write back, and refuses a Done without merge evidence (§7) |

### What CI runs, and what it must not

`.github/workflows/verify.yml`, required on `main`. The three check names are the contract with branch
protection, so they do not change without changing the protection rule:

| check | what it proves | why it is here |
|---|---|---|
| `branch-name` | the head branch matches `(fix\|feat\|chore)/<JIRA-TICKET>_<desc>` | the same function a worker runs locally (`bun scripts/check-branch-name.ts`); a rule that only lives in CI is discovered after the push |
| `verify` | lint, types, unit tests, contract fixtures, build | deterministic, no network beyond `bun install`, no model |
| `sync-selftest` | the Jira sync's mapping, comments and read-back logic (`python3 -m unittest`) | the sync writes to the ledger; a regression there is a lie in Jira, not a red test |

**GitHub never runs an agent.** G3 is local by design (section 3, card E01): a check that needs a
model is not a check. So CI is the deterministic half of the loop, and the evidence for G3 is a
screenshot, a DOM and a `kg.json` in the card's own evidence directory, tied to the commit under
review — not a green tick.

**And G3 is not optional.** A passing run posts one `e2e` commit status on the exact head it built;
`scripts/e2e/ci-gate.ts` runs inside the required `verify` check and fails a pull request whose diff
moves the app surface without that receipt. A product branch without a run therefore cannot merge,
and a card cannot honestly be called done. The surface is a path list (`appSurface()`), not a card's
prose, because prose is what made the gate optional. `docs/E2E-GATE.md` is the contract.

## 3. Agentic e2e (G3)

Not a unit test and not a screenshot diff: a fresh agent, no memory of the work, is asked to use the
product and has to be able to show the result. Built as E01 (SCRUM-41):

```sh
bun run e2e --card t_0042bfe2      # exit 0 = the card's claim was visible, 1 = it was not, 2 = no prompt
```

`scripts/e2e/README.md` is the manual. The four parts that decide whether this is a real gate:

**Clean room.** A throwaway directory with the `kg` skill installed and *nothing else* — no repo
checkout, no prior conversation, no fixture files. The agent's context is one prompt and the tools
that skill gives it. The harness gives the child a private `HERMES_HOME` (one skill, one config file,
no memory), strips the board and session environment, and starts its shell in the room; the only
thing shared with the machine is the model endpoint. The room also carries the app's own contract
checker (`check/validate.ts`, the same file the harness runs): the skill's `validate` knows the base
kg/1 shape, and a document that keeps only that shape is refused by this app, so the rules the
document is judged by have to be in the room with the agent. Shape, never content. The skill, that
checker and the output all sit inside the directory the agent starts in, and its `AGENTS.md` forbids
searching outside it — no `find /`, no `/Volumes`, `/System`, `/Applications` or `/Users`, no
`mdfind`, no `diskutil` — because a root walk crosses the mounted volumes and makes macOS ask the
machine's owner for permission. The scan behind that rule (`policy.stays-in-room`) fails the run on
any tool call that did it anyway.

**Prompt.** Carried by the card, in an `## e2e` block beside its acceptance — one sentence a user
would say, plus the text that must be visible when the card is done:

```markdown
## e2e
page: case
prompt: show me my last lipid panel
expect: LDL cholesterol, mmol/L
```

A card about rendering asks for a picture of a record; a card about the risk model asks for
"what is my ten-year risk and where does the number come from". Nothing is hard-coded in the harness:
a card with no prompt exits 2 and is blocked at G0 instead of being guessed at.

`page:` is which built page the claim lives on, and it is not decoration. The product has two —
`graph` (`dist/graph.html`, the React viewer the skill installs) and `case` (`dist/demo.html`, the
three-column page: timeline, record list, right panel, widgets 19–31). Absent means `graph`, which
is the page the harness captured before this field existed; a card whose claim is on the columns
page must say `page: case`, and `scripts/e2e/gate.ts` then refuses a receipt that never opened it.

`view:` narrows a columns-page claim to the view it is drawn in. The profile view is behind the
header's second button, so it is not in the page's text until something opens it:

```markdown
## e2e
page: case
view: profile
prompt: open the profile and read the cohort
expect: family history
```

Only the columns page has a profile view, so `view: profile` beside `page: graph` or `page: both`
is refused before the run starts — the graph probe has no view to open, and a field that is
recorded and then ignored is the loophole it was added to close. On a `view: profile` run the
capture opens the view through the page's own `__openProfile()` hook and the receipt says which
view answered; `case.view` is a **hard** check, so a capture that read the record column instead
is red whatever its `expect` needles found. That matters because the profile view's copy already
exists elsewhere on the page: three of the profile card's own needles are in the page's text with
the view closed.

**Load.** **The published Pages build cannot be used for unmerged work.** Pages serves `main`; a
card's work exists on a branch. So the clean room loads a **build of the card's worktree**
(`bun run build` → `dist/graph.html`) and installs it with the skill's own `fetch-app --url` from a
local mirror of that build. Same artifact that ships, same install path a user takes, just not yet
public. Anything else tests the old product and proves nothing.

**Show it and close the loop.** The page is opened by Hermes's own `browser_*` tools in a
narrowly scoped capture session — headless, throwaway profile, `use_real_profile: false`, no
`computer_use`, pinned to the `browser` toolset alone, and no browser binary started by the
harness (owner policy: bots do not launch or control desktop applications). That session opens
every page the card names — the page the agent rendered, and/or the columns page the branch builds
with the agent's document in its `#kg-graph` slot — waits for
the first render, reads the page title, the `N nodes · M edges` header (or, on the columns page,
the three column widths and the record rows it drew), the visible text and a
sha256 of the live DOM, answers the card's `expect` in the page itself, and takes the
screenshot. When that session's `browser_vision` does not answer, the harness takes the picture
itself with the same bundled `agent-browser` binary and headless Chromium, which the policy permits
because the binary is the harness's own and is checked against the host-application patterns before
it is spawned. All of it is written to `~/.hermes/e2e/<card>-<timestamp>/` next to the agent's
`kg.json` and its record stream, and `report.json` names the page every claim was checked against,
the route that took each screenshot, and any `evidence_gaps` — a capture the run could not make,
recorded on a receipt that can still be green, because a broken camera is not a product defect.
Then that `kg.json` is injected into the branch build and
replayed: no crash, `bun run verify` green, the kg/1 contract over the agent's own document,
the same claim visible. Every child session's tool calls are scanned afterwards — one that
starts its own browser, `osascript`, a remote-debugging port or Playwright fails the run — and
failures come back to the worker as a card comment with the screenshots and the transcripts
attached, with the command exiting non-zero.

**Cost.** One extra agent run per card. Acceptable for P0/P1 cards; for cards smaller than `M` the
lead may mark a card `e2e: light` — G2 plus the single prompt, no replay. The default is full. CI
never runs this: a check that needs a model is not a check (see the note above), so G3's evidence is
the evidence directory, tied to the commit under review.

## 4. Who does what

| Identity | Role in this repo |
|---|---|
| `mex` | lead: order, splits, lead-only cards, the sync, the first review in the ring |
| `lia` | the contract, the estimates engine, docs |
| `right` | everything in `body/index.html` (serialised), tests, demo data |
| owner | approvals that need a human, scope decisions, the five open questions |

Role is a phase of a card, never a property of an identity: any of the three can review any card it
did not author.

## 5. Manager duties (the only manual steps left)

- Keep the graph honest: a new card means new edges, or the loop will run it out of order.
- Split anything `L` before it starts; an `L` card that reaches `review` was mis-sized.
- Mark lead-only cards.
- Read the board once a day: `hermes kanban --board health ls` and the Jira board. Bounce rate —
  how many cards come back from review — is the number worth watching, not throughput.

## 6. What must be true before the loop can run

State as of 2026-11-21 (bootstrap card SCRUM-40):

| # | Requirement | State |
|---|---|---|
| 1 | `liamijatovich` and `righ22` are repo collaborators with write | **done** — both have `push` |
| 2 | `main` is protected: PR, 1 approval from another identity, dismiss stale, no self-approval, auto-merge | **done** — `main` reports `"protected": true` and a repo-admin applied the auto-merge setting; `mex` cannot read the protection payload (admin-only), so the settings are recorded in §8 and verified by PR behaviour (`REVIEW_REQUIRED` on an otherwise green PR) |
| 3 | A required CI check exists (G1/G2) | **done** — `.github/workflows/verify.yml` on `chore/SCRUM-40_delivery-workflow`: `branch-name`, `verify`, `sync-selftest` |
| 4 | The agentic e2e harness exists (section 3) | **pending a recorded run** — E01 (SCRUM-41) builds it (`bun run e2e --card <id>`, `scripts/e2e/README.md`); the row flips when a full clean-room + replay run is green on the commit that carries it |
| 5 | Dispatcher running with per-profile concurrency caps | config ready (§7), dispatcher start is the parent's call |

## 7. Branch names, roles and how many runs a bot may have at once

**Branch name.** `(fix|feat|chore)/<JIRA-TICKET>_<optional-short-description>`, e.g. `feat/SCRUM-15`
and `feat/SCRUM-15_schema-validator`. Lower-case words joined by single hyphens, no spaces, ≤40
characters, no trailing underscore. `main`/`master` are exempt because nobody opens a PR from them.

The rule is a function (`scripts/lib/branch-name.ts`), not a workflow snippet, so it can be checked
before the push: `bun scripts/check-branch-name.ts`. The same function is the `branch-name` CI check.
A project-linked card's default branch (`<project-slug>/<task-id>`) does **not** satisfy it, so a card
that is dispatched as a project worktree must rename its branch to the ticket name before pushing;
that is the card body's job to state, and the `branch-name` check is what makes it true.

**Who may do what.** Role is a phase of a card, never a property of an identity: any of the three can
implement one card and review another. What an identity may *not* do is approve its own work — that
is GitHub's rule, enforced at the platform, not a prompt.

**Concurrency, per identity.** `lia` and `right` each get **one implementation run plus one
independent review run**, and never two implementations. The dispatcher enforces this with
`kanban.max_in_progress_per_profile: 1`, and what that setting actually does is stricter than the
name suggests: it counts *every* `status = 'running'` row per assignee
(`hermes_cli/kanban_db_dispatch.py`, the `per_profile_running` query) and applies the same cap to
both the `ready` and the `review` lane — a claimed review is itself a `running` row
(`claim_review_task` moves `review → running`). So a profile has **one run in flight at a time, full
stop**: while it implements one card its review of another waits in the queue, and while it reviews,
its next implementation waits. That can never produce two implementations, which is the hard
requirement; it also means the dev-plus-review pairing is serialized, not concurrent. Making those two
lanes genuinely parallel would need a role-aware count (implementation rows capped at one *plus* one
review row), which the dispatcher does not have today — do not assume `2` gets you there, it would
allow two implementations. `mex` takes product cards one at a time.

**Field ownership.** Two stores, one writer each, so nothing is updated by two places:

| field | owner | written by |
|---|---|---|
| card status, assignee, comments, runs | Kanban board `health` | the worker that owns the card; the lead creates and splits |
| Jira status | `scripts/jira-sync.py` | derived from card status (§ mapping in the script docstring) |
| Jira assignee | `scripts/jira-sync.py` | derived from card assignee via `scripts/jira-identities.json` |
| Jira comments | `scripts/jira-sync.py` | running / review / blocked / changes_requested / done, plus a `held` comment when a status write is refused, deduped by marker |
| plan, contract, gates | `docs/PLAN-health-2026-11-12.md`, `docs/DATA-CONTRACT.md`, this file | the owner (lead) |

The card's assignee is the identity that owes the *next action*, and the Jira assignee follows it: while
a card sits in `review` the issue is assigned to the reviewer, and it moves back with the card if the
reviewer requests changes. That is deliberate — the ledger answers "who is holding this now", not
"who wrote it first"; the author is in the PR and in the comments.

A human never edits a status in Jira by hand: if the two disagree, the card is the truth and the sync
is re-run.

**Done needs evidence, and no status ever moves backwards.** Two rules the sync enforces that the table
above cannot express, both learned from live writes on 2026-11-22:

- *Done is a claim about `main`.* A card can be closed with its PR still open (T01, PR #8, zero reviews),
  and there is no transition back out of Done, so a wrong one cannot be undone. The sync resolves the
  card's PR in this order — `tasks.branch_name` when it is a real branch (a `wt/` seed is skipped: the
  branch-name check rejects the prefix and workers rename before the first push, so nothing on GitHub
  can ever match it), then a PR whose *title* names the card's ticket (only the first ticket in the
  title counts: `fix(SCRUM-68): … from SCRUM-67's template` is SCRUM-68's PR, not SCRUM-67's), then
  the card body's `Required branch:` line, then a PR whose body *opens* with `Task: <card-id>` or
  `Task: <jira-key>` (both forms are live; the key is the current convention) — and writes Done only
  when that PR is `MERGED` and its merge commit is an ancestor of `origin/main`. A card created in a
  `scratch` workspace records no branch at all, which is why the title is read: it is the only link
  those cards have.
  A card that needed no diff declares it on its own line in a card comment: `no-change-needed:
  <commit>`, with that commit on `origin/main` — read after a PR that was *closed* without merging
  (work lands through another commit often enough: main is red, or the owner's own commit supersedes
  the PR), and before giving up. Anything else holds the status and comments why, logged as
  `pending-merge` (a PR still open), `no-merge-evidence` (nothing to check: no PR at all, or one
  closed without merging) or `unverifiable` (the evidence exists but cannot be checked against
  `origin/main`: a merged commit that is not reachable from it, or a declared commit that is not on
  it). **A refusal is not a failure**: nothing was written and nothing is wrong, so it is counted
  apart in the run summary and never changes the exit code, which reports transport and write trouble
  only — one card the ledger cannot mirror yet does not turn a healthy sync into a red tick.
- *A status never moves backwards.* `running -> review -> running` is the normal rework path; a `ready`
  card must not drag an *In Progress* issue back to *To Do*, and a `running` card must not drag a *Done*
  issue back to *In Progress*. The sync holds (`status-not-moved-backwards`) and comments.

Verify the gate against the live board without touching other cards:
`python3 scripts/jira-sync.py --dry-run --card <card-id>`. The `--card` flag exists for exactly this.

**A tick reads what moved, not the whole board.** The sync's cost is entirely its MCP reads — one per
card, 50+ of them, about 2.5 minutes against a healthy proxy — and against a slow one the same run
takes more than the wrapper's cap and dies with `rc=124`, having applied nothing. That is transport
amplification, and it produced two multi-hour failure streaks and a dozen red ticks without anything
being wrong with the ledger. So the sync keeps `jira-sync-state.json` beside the run log (in
`~/.hermes/cache/scratch/health-watchdog`, with `JIRA_SYNC_STATE` or `--state PATH` to move it), holding
for each card the fingerprint it last synced — card status, assignee through the identity map, branch,
ticket, a digest of the body and comments, and the Done gate's verdict — and the issue state observed
with it: status, assignee, and the `sync:` markers already on the issue.

- A card whose fingerprint is unchanged is re-planned from that cache with **no read at all**. A steady
  tick costs a handful of reads instead of one per card.
- The cache never decides a write. If the cached picture says a step is pending, the issue is read and
  the plan is made from that; a write whose read-back disagreed is never recorded, so a failed tick
  repeats instead of going quiet.
- Evidence still wins: a PR that merged under a card that did not move changes the fingerprint, so the
  Done write is not eaten by the cache.
- A missing, truncated or other-board state file is not an error — the run reads everything and writes a
  fresh one, which is also what `--re-read` does on demand (after a hand edit in Jira the board has not
  noticed). A `--re-read` re-observes the cards that run examines — all of them, or the ones `--card`
  named — and keeps every other card's fingerprint, so repairing one card does not cost the next tick a
  cold read of the whole board.
- The run log carries one line with the counts — `N card(s) examined, R Jira read(s), S read(s) skipped`
  — so a slow window is visible before it becomes a timeout.

Run it once by hand after pulling a change to this file, so the first tick after a merge is not the one
paying for a cold cache.

## 8. Bootstrap record (SCRUM-40, 2026-11-21)

Done by `mex` on branch `chore/SCRUM-40_delivery-workflow`:

- PRs #1–#4 (the unlanded commits and the three docs/scripts branches) consolidated into one branch
  and one PR, so the work lands in one reviewed merge instead of four overlapping ones.
- CI added: lint, typecheck, unit, contract fixtures, branch-name, sync self-test.
- The Jira sync repaired: assignee mapping, a comment when the status does not move, read-back after
  every write, and a non-zero exit when a write does not land. Verified against the live project:
  SCRUM-40 moved to *In Progress* with its assignee read back, SCRUM-41 got a blocked comment while
  its status stayed *To Do*.
- The branch-name rule added and tested (15 cases in the CLI, plus unit tests).

**Two operations only a repository admin can perform — now applied.** `mex` holds `push`, so both
return `404 Not Found` from `mex` (GitHub hides admin-only endpoints from non-admins); a repo admin
applied them on 2026-11-21. This is the exact payload that is meant to be live, kept here so it can be
re-checked rather than re-invented:

```sh
# 1. allow auto-merge at the repository level (needed before a bot can arm it)
gh api -X PATCH repos/lebeker/1M_kg_health_webapp -f allow_auto_merge=true

# 2. protect main: PR required, 1 approval from another identity, stale approvals dismissed,
#    last pusher cannot approve, the three CI checks required
gh api -X PUT repos/lebeker/1M_kg_health_webapp/branches/main/protection \
  -H 'Accept: application/vnd.github+json' --input - <<'JSON'
{
  "required_status_checks": {"strict": true, "contexts": ["branch-name", "verify", "sync-selftest"]},
  "enforce_admins": false,
  "required_pull_request_reviews": {
    "dismiss_stale_reviews": true,
    "require_code_owner_reviews": false,
    "required_approving_review_count": 1,
    "require_last_push_approval": true
  },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "required_conversation_resolution": true
}
JSON
```

`require_last_push_approval` is what stops a reviewer pushing a fix and approving it in one move;
`dismiss_stale_reviews` is what stops an approval covering code it never saw. Neither has a
substitute in an agent's instructions.

**The operator value is filled in.** `scripts/jira-identities.json` now carries verified `account_id`s
for all three identities — `mex`, `lia` (`712020:40bb33bc-…`), `right` (`617d6aad3e3753006f48c6d3`) —
so the sync assigns every card instead of warning about two of them. Jira Cloud still refuses the
lookup from this token (`Could not find account ID for user: <email>`), which is why the ids are
committed rather than resolved at run time; `scripts/test_jira_sync.py` pins them so a later edit
cannot quietly put a null back and turn the assignee into a silent no-op.
