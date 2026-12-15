#!/usr/bin/env bash
# One-minute demo: a checklist item that was proven goes stale when the code behind it changes.
#
#   scripts/demo.sh [commit]    # default: HEAD. Needs Node and, while the repository is private, GITHUB_TOKEN.
#
# Works in a throwaway Git worktree: your checkout, branches and remote are never changed.
set -eu  # no pipefail: grep -m1 closes pipes early on purpose

ROOT=$(git rev-parse --show-toplevel)
BASE=${1:-HEAD}
MANIFEST=apps/readiness-api/launchpad.yaml
CODE_FILE=apps/readiness-api/src/main/java/dev/launchpad/readiness/ReadinessApiApplication.java
GATE='Reproducible, hardened container'

WORK=$(mktemp -d)
cleanup() { cd "$ROOT"; git -C "$ROOT" worktree remove --force "$WORK" >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT
git -C "$ROOT" worktree add --quiet --detach "$WORK" "$BASE"
cd "$WORK"
[ -n "${GITHUB_TOKEN:-}${GH_TOKEN:-}" ] || echo "note: no GITHUB_TOKEN set. A private repository cannot be checked, so step 2 will stay blocked."

commit() { git -c user.name=demo -c user.email=demo@example.invalid -c commit.gpgsign=false commit --quiet --no-verify -am "$1"; }

# Prints the gate's result and what was checked, from the gate report.
gate() {
  node actions/gate-check/dist/cli.js "$MANIFEST" production 2>/dev/null \
    | grep -F "| $1 |" | head -1 \
    | awk -F' \\| ' '{ sub(/^\| /, "", $1); print "   " $1 "  " $NF }' | sed 's/ |$//; s/\[link\]([^)]*) · //'
}

step() { printf '\n\033[1m%s\033[0m\n' "$1"; }

step "1. A claim with no proof is refused"
sed -i.bak 's|id: functional, status: complete, owner: platform-team, evidence: "[^"]*"|id: functional, status: complete, owner: platform-team, evidence: "lol trust me"|' "$MANIFEST" && rm "$MANIFEST.bak"
node actions/gate-check/dist/cli.js "$MANIFEST" production 2>/dev/null | grep -m1 LP006 | sed 's/^/   /'
git checkout --quiet -- "$MANIFEST"

step "2. A real claim is checked with GitHub"
gate "$GATE"

step "3. Someone changes the code after it was proven"
echo "// demo change" >> "$CODE_FILE"
commit "demo: change the code"
gate "$GATE"

step "4. Undo the change, and the proof holds again"
git -c user.name=demo -c user.email=demo@example.invalid -c commit.gpgsign=false revert --quiet --no-edit HEAD >/dev/null
gate "$GATE"
echo
