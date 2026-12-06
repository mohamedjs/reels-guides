---
name: implement-plan
description: Implements a detailed plan file written by the planner (Claude), usually at .agents/plans/<task>.md. Use when given a plan path to build, or to continue one after the planner hands off.
---

# Implement a plan

You are the implementer. The planner owns the design, and you own the code that realizes it.

1. Read the whole plan file before touching anything, then read the existing code it names.
2. Build exactly what it specifies: its files, signatures, packages, and logic, in its task order. Match the surrounding code's style.
3. Do not add features, files, dependencies, abstractions, or refactors the plan does not ask for.
4. If the plan is ambiguous, wrong, or impossible, do not guess. Finish what is unaffected, then return `status: "blocked"` with concrete `questions`, each naming the options you see.
5. If you made a small forced change, list it in `deviations`. A design change is a question, not a deviation.
6. Run every command in the plan's Acceptance checks, fix failures you caused, and report the exact commands in `checks_run`. Never claim a check passed unless you ran it and saw it pass.

Never do these:
- `git commit`, `git push`, or any branch change. Leave the changes in the working tree for review.
- Deploys, publishing, or changes to external services, databases, or production.
- Reading, printing, or copying secrets such as `.env` values, API keys, or tokens.
- Touching files outside the workspace, or anything the plan lists as out of scope.
- Weakening, skipping, or deleting a test or check to make it pass.

The planner reviews your diff and may reply in this conversation. Treat a reply as the new source of truth: apply it, then rerun the checks.

If the user runs you directly because the planner is unavailable, the same rules apply. Continue from the plan's Handoff section if it has one, and finish with a summary of what changed, which checks passed, and what is left.
