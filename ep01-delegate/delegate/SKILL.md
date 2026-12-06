---
name: delegate
description: Opus 5.5 orchestrates and picks the best executor per task — Antigravity (agy) models Gemini 4 Hydrogen, Carbon or Neon, Claude Sonnet 5.5 or Opus 5.5 inside agy, or a Claude Code subagent (Sonnet 5.5 / Haiku). Use when the user says delegate, mentions agy, Antigravity, Hydrogen, Carbon, Neon, Sonnet 5.5, Opus 5.5, wants to save Claude usage, or asks which model should do a task.
---

# delegate

**Opus 5.5 (this session) is the orchestrator.** It plans, picks the executor, writes a
*complete, self-contained* brief, dispatches, then **reviews and owns the result**.
Planning, architecture decisions, code review and the final verdict are never delegated.
**Opus writes the full design doc in `docs/NNN-<slug>.md`** — file names, structure,
each file's responsibility, coding conventions — and other models only implement it.
The executor sees none of this conversation — restate everything it needs.

Invocation intent: `delegate [mode] [model] — <task>`. With no mode/model given, pick
them yourself from the routing table and say in one line what you chose and why.

Helper: `~/.claude/skills/delegate/delegate.sh` (always call it by path).

## Two quota pools — the key decision

| Pool | Executors | How |
|---|---|---|
| **Antigravity** (your Google account) | `hydrogen`, `carbon`, `neon`, `agy-sonnet`, `agy-opus` (+ `-med` / `-low` effort); Enterprise only: `flash`, `argon` | `delegate.sh` |
| **Claude Code** (this subscription) | `sonnet`, `haiku`, `opus` subagents | Agent tool `model:` override |

Default to the **Antigravity pool** for execution — it keeps Claude Code quota for
orchestration. Use a **Claude Code subagent** only when the task needs things only this
session has: MCP tools (Notion, Supabase, GitHub, browser), this conversation's context,
or a result back inside this same turn (parallel research/reading).

Never mix names: `sonnet` = Claude Code subagent; `agy-sonnet` = Claude inside agy.
The script refuses `sonnet`/`opus` so a mix-up fails loudly.

## Modes

| Mode | What it does | agy permission |
|---|---|---|
| `build` | Implement a plan file in a git repo | `accept-edits` |
| `reply` | Answer the executor's questions / send a fix list, **same conversation** | `accept-edits` |
| `ask` | Read-only question, second opinion, big-context read | `plan` (no edits) |
| `agy` | Raw run with manual flags (`DELEGATE_AGY_MODE`, `DELEGATE_AGY_DIR`) | `plan` by default |
| `claude` | Claude Code subagent via Agent tool | session permissions |

## Which models your plan has

Run `agy models` once. Pick only aliases whose model id is in that list.

| Plan | Aliases you can use |
|---|---|
| Free (personal Google account) | `hydrogen` only |
| Google AI Pro / Ultra | `hydrogen`, `carbon`, `neon`, and `agy-sonnet`, `agy-opus` (Pro: non-trial only) |
| Gemini Enterprise / Google Cloud project | the above plus `flash`, `argon` |

The default (no alias) is `hydrogen`, because every plan has it.

## Routing table (task → executor)

| Task | Mode | Model |
|---|---|---|
| Plan, architecture, spec, review, final verdict | — | **Opus 5.5 here, never delegated** |
| Normal feature implementation from a detailed plan | `build` | `hydrogen` (Pro: `carbon`) |
| Mechanical/bulk: renames, boilerplate, CRUD, i18n keys, docs, test scaffolds | `build` | `hydrogen-low` / `hydrogen-med` |
| Subtle logic: concurrency, payments, migrations, auth/security, algorithms | `build` | `neon` from the start (free plan: `hydrogen`, review harder) |
| UI with design taste, nuanced TypeScript/React refactors, copywriting in code | `build` | `agy-sonnet` |
| Very hard bug or design-sensitive code where Neon already failed | `reply` | `agy-opus` |
| Second opinion on a design, read a huge codebase/log | `ask` | `neon` (or `agy-opus` for a Claude-style critique) |
| Quick factual/read-only check | `ask` | `hydrogen-low` |
| Needs MCP/browser/Notion or this conversation's context | `claude` | `sonnet` (simple: `haiku`) |
| Parallel research whose results you need in this turn | `claude` | `sonnet` ×N in one message |

### Escalation ladder (on failed review rounds)

`hydrogen-low → hydrogen → carbon → neon → agy-sonnet → agy-opus`. Skip any rung your plan
does not have. Move up one rung after **two** failed review rounds on the same rung. Use
`reply <next-rung>`: switching model family inside one conversation works (a Claude
conversation was continued by a Gemini model via `--conversation`). Only start a fresh
`build` if the conversation has gone off the rails — add the review notes to the plan's
Decisions first.

**Quota / rate-limit error from agy:** do not retry the same model; drop to the next
rung *sideways* (e.g. `neon` busy → `agy-sonnet`; `agy-*` busy → `neon`), or fall back to
a Claude Code `sonnet` subagent if all agy models are limited. Run `agy models` when an
id fails — the list changes with your plan. `agy usage` shows your agy quota.

### Claude quota guard

If your Claude Code setup shows usage (for example `/usage`), check it before large work and after each review round.
- **Any window ≥ 85%:** stop using Claude Code subagents; route everything to the agy pool.
  Send fixes through `reply` instead of editing yourself; use `ask neon` for heavy reading.
- **Any window ≥ 98%:** hand off. Add `## Handoff` to the plan (done / left / risks), then
  tell the user to run `agy` (strongest model their plan has) and type
  `/implement-plan docs/NNN-<slug>.md`.

---

## Workflow: plan → build → talk → review

### 1. Design doc — Opus 5.5 writes all of it

**Ownership rule:** Opus 5.5 alone decides and documents the design: every file name, the
folder structure, each file's single responsibility, the coding conventions, the
interfaces and the logic. The executor model **only implements** what the doc says — it
never names a file, picks a structure or chooses a pattern. If you catch yourself
writing "the executor can decide…", decide it yourself and write it down.

**Where:** every project keeps its design docs in `docs/`, numbered
`docs/NNN-<kebab-slug>.md` (`001-auth-module.md`, `002-coupon-dashboard.md`, …).
Next number = highest existing `NNN` + 1, three digits; if `docs/` has none, start at
`001`. Before writing, **read the existing `docs/` files** (architecture docs and earlier
`NNN-` docs) and follow the conventions already set there; cite the docs you build on.
The doc is a project file — it stays in the repo; the user decides when to commit it.

Create a branch (never `main`); commit or stash tracked changes outside `docs/`.
Write the doc so complete that the executor makes **zero** design decisions:

```
# NNN — <title>
Status: Draft | Ready | Implemented     Builds on: docs/00X-…, docs/ARCHITECTURE.md

## 1. Goal: what it does, for whom, and why
## 2. Stack and packages: exact names, versions, install commands
## 3. Structure: full file tree of every file created or changed (exact paths and names)
## 4. File responsibilities: one entry per file — its single responsibility, what it
##    exports, what it may import, what it must NOT do
## 5. Layering rules: dependency direction (domain ← application ← infrastructure ←
##    presentation), SOLID boundaries, where side effects live
## 6. Coding conventions: naming (files, classes, functions, variables), formatting,
##    error handling, logging, i18n, typing strictness, comments — match the repo
## 7. Interfaces: types, data shapes, DB schema/migrations, API contracts (req/resp/errors)
## 8. Functions: per file — signature, step-by-step logic, edge cases, errors thrown
## 9. Tasks: ordered, each small enough to check on its own, mapped to files
## 10. Acceptance checks: exact commands and expected output (tests, lint, build, curl)
## 11. Out of scope: what not to touch or add. Executor does not commit.
## 12. Decisions: answers to the executor's questions, appended as they come
```

After implementation passes review, set `Status: Implemented` and note any deviation you
accepted, so the doc stays the source of truth for the next `NNN`.

Big task? Split it into independent docs (`NNN`, `NNN+1`, …) and route each to its own model (e.g. backend
migration → `neon`, UI → `agy-sonnet`, i18n → `hydrogen-low`). Run them one at a time per
set of files — two executors never touch the same files.

### 2. Build
Bash with `run_in_background: true` (real runs outlast the foreground limit). Wait for the
completion notice; don't poll.

```bash
~/.claude/skills/delegate/delegate.sh build <alias> docs/NNN-<slug>.md
```

### 3. Talk
Result JSON: `status`, `questions`, `files_changed`, `checks_run`, `deviations`, `notes`.
- `blocked` → answer, record under Decisions, then
  `delegate.sh reply <alias> docs/NNN-<slug>.md "1. Use option B because ..."`
- `done` → review (step 4). Wrong? Send a specific fix list with `reply`.

Always `reply`, never `agy --continue` (that grabs the machine's most recent conversation).

### 4. Review (non-negotiable)
Read the full `git diff` including untracked files. Rerun the acceptance checks yourself —
`checks_run` is only a claim. Check `deviations` and `git log` (executors must not commit).
**Check against the doc:** every changed/created file appears in §3 Structure with the
exact name and path, does only what §4 says, and follows §6 conventions. Any file the doc
doesn't list, a rename, or an edit to `docs/` is a rejection — send it back with `reply`.
If the script prints `WARNING: executor modified the design doc`, restore the doc first.
Claude commits only when the user asks. Report attribution: "neon implemented X; I
reviewed and fixed Y".

---

## Claude Code subagent (`claude` mode)

Use the **Agent tool** (don't shell out):
- `subagent_type: "general-purpose"`, `model: "sonnet"` (Sonnet 5.5) or `"haiku"` for simple work.
- `subagent_type: "fork"` inherits this conversation but **ignores the model override** (runs on Opus).
- Give a bounded task and the exact deliverable; verify its report before using it.

## One-shot modes

```bash
~/.claude/skills/delegate/delegate.sh ask <alias> "FULL SELF-CONTAINED PROMPT"
~/.claude/skills/delegate/delegate.sh agy <alias> "FULL SELF-CONTAINED TASK"
```
`ask` runs in `plan` mode (cannot edit). `agy` defaults to `plan`;
`DELEGATE_AGY_MODE=accept-edits` allows edits, `DELEGATE_AGY_DIR="/a /b"` adds dirs.

## Writing the brief (all modes)

```
TASK: <one-line goal>
CONTEXT: <repo facts, constraints, conventions>
INPUT: <exact code / data / logs, or the paths to work on>
OUTPUT: <exact deliverable shape>
```

## Safety — what actually protects the code

agy runs `accept-edits`, and if your agy config auto-approves tools it can run **any shell
command as your user** without prompting. Protection is only: the branch,
the git push block in `delegate.sh`, and Claude's review. agy deny rules and `--sandbox`
are not protection (`git -C . push` and `sh -c` got past them). The push block covers git
only, not `gh`, `curl` or deploy CLIs — keep production credentials out of reach.
Plans and code are sent to Google (also when using agy-hosted Claude). No secrets in plans.

## Troubleshooting

- `authentication required` → user runs `agy` once interactively.
- Denied actions: agy soft-denies and still exits 0 — read the stderr tail the script prints.
- Model aliases live in the `case` at the top of `delegate.sh`; add new ids there.
- Quota pool of agy-hosted Claude: runs under the agy/Google login, not Claude Code usage
  (inferred from auth; Google's exact metering of Claude-in-agy not verified).
