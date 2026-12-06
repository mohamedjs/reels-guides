#!/usr/bin/env bash
# delegate.sh — Claude plans, an Antigravity (agy) model executes, Claude reviews.
#
#   delegate.sh build <alias|model-id> docs/NNN-x.md          implement a design doc
#   delegate.sh reply <alias|model-id> docs/NNN-x.md "<msg>"  answer / send fixes, same conversation
#   delegate.sh ask   <alias|model-id> "<prompt>"          read-only question or second opinion
#   delegate.sh agy   <alias|model-id> "<prompt>"          raw agy run (DELEGATE_AGY_* below)
#   delegate.sh gemini <model> "<prompt>"                        alias of ask (gemini CLI is not logged in)
#
# build/reply write .agents/runs/<doc>.run.json (conversation id) and .run.log (stderr), git-ignored.
#
# Env: DELEGATE_AGY_BIN=/path/to/agy  agy binary (default: agy on PATH, else ~/.local/bin/agy)
#      DELEGATE_TIMEOUT=30m          agy --print-timeout
#      DELEGATE_ALLOW_MAIN=1         let build/reply run on main/master
#      DELEGATE_AGY_MODE=plan|accept-edits, DELEGATE_AGY_AUTO=1, DELEGATE_AGY_DIR="a b"   (agy backend only)
#
# Exit: 2 = usage or precondition error; otherwise agy's exit code.

set -uo pipefail

AGY="${DELEGATE_AGY_BIN:-$(command -v agy || echo "$HOME/.local/bin/agy")}"
TIMEOUT="${DELEGATE_TIMEOUT:-30m}"
CMD="${1:-}"; MODEL="${2:-default}"

die() { echo "delegate: $*" >&2; exit 2; }

[ -x "$AGY" ] || die "agy not found at $AGY: install the Antigravity CLI or set DELEGATE_AGY_BIN"

# agy-sonnet / agy-opus = Claude hosted inside agy (Antigravity quota), NOT the
# Claude Code subagent `sonnet`/`opus` (Claude quota). Keep the names distinct.
case "$MODEL" in
  # Personal Google accounts (run `agy models` to see yours). Free plan: hydrogen only.
  hydrogen|default) MODEL=gemini-4-hydrogen-high ;;
  hydrogen-med)   MODEL=gemini-4-hydrogen-medium ;;
  hydrogen-low)   MODEL=gemini-4-hydrogen-low ;;
  carbon)         MODEL=gemini-4-carbon-high ;;      # Google AI Pro / Ultra
  carbon-med)     MODEL=gemini-4-carbon-medium ;;
  carbon-low)     MODEL=gemini-4-carbon-low ;;
  neon)           MODEL=gemini-4-neon-high ;;        # Google AI Pro / Ultra
  neon-med)       MODEL=gemini-4-neon-medium ;;
  neon-low)       MODEL=gemini-4-neon-low ;;
  agy-sonnet)     MODEL=claude-sonnet-5-5-high ;;    # Google AI Pro (non-trial) / Ultra
  agy-sonnet-med) MODEL=claude-sonnet-5-5-medium ;;
  agy-sonnet-low) MODEL=claude-sonnet-5-5-low ;;
  agy-opus)       MODEL=claude-opus-5-5-high ;;      # Google AI Pro (non-trial) / Ultra
  agy-opus-med)   MODEL=claude-opus-5-5-medium ;;
  # Gemini Enterprise / Google Cloud projects only.
  flash)          MODEL=gemini-3.8-flash-high ;;
  flash-med)      MODEL=gemini-3.8-flash-medium ;;
  flash-low)      MODEL=gemini-3.8-flash-low ;;
  argon)          MODEL=gemini-4-argon-high ;;
  argon-med)      MODEL=gemini-4-argon-medium ;;
  argon-low)      MODEL=gemini-4-argon-low ;;
  sonnet|opus|haiku|fable) die "'$MODEL' is a Claude Code subagent: use the Agent tool. For Claude inside agy use agy-sonnet / agy-opus" ;;
esac

# Rewrites every push URL inside git itself, so it also holds for `git -C . push`,
# `sh -c`, and /usr/bin/git, which agy deny rules and --sandbox both let through
# (tested with agy 1.5). Fetch and local commits still work.
# Note: this stops git only, not `gh`, curl, or deploy CLIs. Add a container if that matters.
n="${GIT_CONFIG_COUNT:-0}"
export "GIT_CONFIG_KEY_$n=url.file:///dev/null/push-blocked-by-delegate/.pushInsteadOf"
export "GIT_CONFIG_VALUE_$n="
export GIT_CONFIG_COUNT=$((n + 1))

SCHEMA='{"type":"object","properties":{
  "status":{"type":"string","enum":["done","blocked"]},
  "questions":{"type":"array","items":{"type":"string"}},
  "files_changed":{"type":"array","items":{"type":"string"}},
  "checks_run":{"type":"array","items":{"type":"string"}},
  "deviations":{"type":"array","items":{"type":"string"}},
  "notes":{"type":"string"}},
  "required":["status","questions","files_changed","checks_run","deviations","notes"]}'

ask() {
  [ -n "${1:-}" ] || die "usage: delegate.sh ask <alias|model-id> \"<prompt>\""
  exec "$AGY" --mode plan --model "$MODEL" --print-timeout "$TIMEOUT" \
    -p "$1

Answer directly in your reply text. Do not create artifacts." </dev/null
}

run_plan() {
  local plan msg root run log tmp cid="" rc
  [ -n "${3:-}" ] || die "usage: delegate.sh $CMD <alias|model-id> <plan.md>"
  plan=$(realpath -- "$3" 2>/dev/null) && [ -f "$plan" ] || die "plan not found: $3"
  msg="${4:-}"
  root=$(git -C "$(dirname "$plan")" rev-parse --show-toplevel 2>/dev/null) \
    || die "the plan must live inside a git repo (agy only sees its workspace)"
  cd "$root" || exit 2
  # Run state lives outside docs/ so the design docs stay clean.
  mkdir -p .agents/runs
  run=".agents/runs/$(basename "$plan" .md).run.json"; log="${run%.json}.log"

  case "$(git branch --show-current)" in
    main|master) [ "${DELEGATE_ALLOW_MAIN:-0}" = 1 ] || die "on the default branch, create a branch first" ;;
  esac

  local exclude; exclude=$(git rev-parse --git-path info/exclude)
  grep -qxF '.agents/' "$exclude" 2>/dev/null || echo '.agents/' >> "$exclude"

  local rule="RULES: $plan is the design document written by the reviewer (Claude Opus).
Follow it exactly: the file names, folder structure, each file's responsibility, the
coding conventions and the interfaces it defines. Do not rename, add or move files beyond
what it lists. Never edit $plan or anything under docs/. If the document is unclear or
wrong, stop and ask in \"questions\" instead of deciding yourself."

  local -a resume=()
  if [ "$CMD" = build ]; then
    # The design doc itself may be uncommitted; everything else must be clean.
    git diff --quiet HEAD -- . ":(exclude)docs" 2>/dev/null
    [ $? -eq 1 ] && die "tracked changes outside docs/, commit or stash so the diff is reviewable"
    msg="/implement-plan $plan

$rule"
  else
    [ -n "$msg" ] || die "usage: delegate.sh reply <alias|model-id> <plan.md> \"<message>\""
    cid=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("conversation_id",""))' "$run" 2>/dev/null)
    [ -n "$cid" ] || die "no conversation id in $run, run build first"
    resume=(--conversation "$cid")
    msg="Reviewer message on $plan:

$msg

$rule"
  fi

  local before; before=$(sha256sum "$plan" | cut -d' ' -f1)
  tmp="$run.tmp"
  "$AGY" -p "$msg" "${resume[@]}" --model "$MODEL" --mode accept-edits \
    --print-timeout "$TIMEOUT" --output-format json --json-schema "$SCHEMA" \
    </dev/null >"$tmp" 2>"$log"
  rc=$?

  # A failed run may have no id. Keep the previous file so `reply` can still resume.
  if grep -q '"conversation_id"' "$tmp" 2>/dev/null; then mv "$tmp" "$run"; else
    echo "delegate: agy gave no usable result (exit $rc)" >&2
    head -c 2000 "$tmp" >&2; rm -f "$tmp"; tail -5 "$log" >&2; exit "${rc/#0/1}"
  fi

  python3 - "$run" "$MODEL" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
u = d.get("usage") or {}
print(f"status={d.get('status')} model={sys.argv[2]} conversation={d.get('conversation_id')} "
      f"seconds={d.get('duration_seconds', 0):.0f} tokens={u.get('total_tokens')}")
if d.get("error"):
    print("error:", d["error"])
r = d.get("structured_output")
print(json.dumps(r, indent=2, ensure_ascii=False) if r else d.get("response", ""))
PY
  [ "$(sha256sum "$plan" | cut -d' ' -f1)" = "$before" ] \
    || echo "WARNING: executor modified the design doc $plan — restore it and reject the run"
  [ -s "$log" ] && { echo "--- agy stderr (may list denied actions) ---"; tail -5 "$log"; }
  echo "--- git status ---"; git status --short
  return "$rc"
}

case "$CMD" in
  build|reply) run_plan "$@"; exit $? ;;
  ask|gemini)  ask "${3:-}" ;;
  agy)
    [ -n "${3:-}" ] || die "usage: delegate.sh agy <alias|model-id> \"<prompt>\""
    set -- --model "$MODEL" --mode "${DELEGATE_AGY_MODE:-plan}" --print-timeout "$TIMEOUT" -p "$3"
    [ "${DELEGATE_AGY_AUTO:-0}" = 1 ] && set -- --dangerously-skip-permissions "$@"
    for d in ${DELEGATE_AGY_DIR:-}; do set -- --add-dir "$d" "$@"; done
    exec "$AGY" "$@" </dev/null
    ;;
  claude) die "for claude, use the Agent tool with a model override, see SKILL.md" ;;
  *) die "usage: delegate.sh <build|reply|ask|agy|gemini> <alias|model-id> ..." ;;
esac
