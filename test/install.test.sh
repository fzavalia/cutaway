#!/usr/bin/env bash
# Installs the skill into throwaway HOMEs, through every install path, and runs the installed CLI.
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
T="$(mktemp -d)"

trap 'rm -rf "$T"' EXIT

pass() {
  printf 'PASS %s\n' "$*"
}

fail() {
  printf 'FAIL %s\n' "$*"
  exit 1
}

# 1. From a local checkout
export HOME="$T/home1"
mkdir -p "$HOME"
FZ_APP_DESIGNER_SRC="$REPO" bash "$REPO/install.sh" >/dev/null
S="$HOME/.claude/skills/fz-app-designer"

if [ ! -f "$S/SKILL.md" ] || [ ! -f "$S/reference/SCHEMA.md" ] || [ ! -f "$S/bin/design.mjs" ] || [ ! -f "$S/bin/viewer.html" ]; then
  fail "local install missing files"
fi

pass "local install puts SKILL.md, reference and bin in ~/.claude/skills/fz-app-designer"

# 2. The installed CLI runs with no node_modules anywhere above it
W="$T/work"

mkdir -p "$W"
cd "$W"
node "$S/bin/design.mjs" init --title "Todo app" >/dev/null

if ! node "$S/bin/design.mjs" check | grep -q "2 nodes"; then
  fail "check"
fi

if ! node "$S/bin/design.mjs" build >/dev/null || [ ! -f docs/design/dist/index.html ]; then
  fail "build"
fi

if ! node "$S/bin/design.mjs" tree | grep -q "nodes/app.yaml"; then
  fail "tree"
fi

if ! node "$S/bin/design.mjs" show user | grep -q "interacts → app"; then
  fail "show"
fi

pass "installed CLI: init, check, build, tree, show"

# 3. Reinstall over an existing install (upgrade) leaves no temp folders behind
echo stale > "$S/stale.txt"
FZ_APP_DESIGNER_SRC="$REPO" bash "$REPO/install.sh" >/dev/null

if [ -e "$S/stale.txt" ]; then
  fail "upgrade kept old files"
fi

if [ -n "$(ls -A "$HOME/.claude/skills" | grep -v '^fz-app-designer$' || true)" ]; then
  fail "upgrade left temp folders: $(ls -A "$HOME/.claude/skills")"
fi

pass "reinstall replaces the old copy cleanly"

# 4. Download path: a GitHub-style tarball (top folder <repo>-<ref>/) over file://
mkdir -p "$T/pkg/fz-app-designer-main"
cp -R "$REPO/skill" "$REPO/install.sh" "$T/pkg/fz-app-designer-main/"
tar -czf "$T/repo.tgz" -C "$T/pkg" fz-app-designer-main
export HOME="$T/home2"
mkdir -p "$HOME"
FZ_APP_DESIGNER_TARBALL="file://$T/repo.tgz" bash "$REPO/install.sh" >/dev/null

if [ ! -f "$HOME/.claude/skills/fz-app-designer/bin/design.mjs" ]; then
  fail "tarball install"
fi

pass "tarball download install (curl | tar)"

# 5. curl | bash with arguments, as users run it (script read from stdin)
export HOME="$T/home3"
mkdir -p "$HOME" "$T/proj"
cd "$T/proj"
FZ_APP_DESIGNER_TARBALL="file://$T/repo.tgz" bash -s -- --project < "$REPO/install.sh" >/dev/null

if [ ! -f "$T/proj/.claude/skills/fz-app-designer/SKILL.md" ]; then
  fail "--project install"
fi

if [ -e "$HOME/.claude/skills/fz-app-designer" ]; then
  fail "--project also installed globally"
fi

pass "piped install with --project goes to ./.claude/skills"

# 6. Uninstall
bash "$REPO/install.sh" --project --uninstall >/dev/null

if [ -e "$T/proj/.claude/skills/fz-app-designer" ]; then
  fail "uninstall"
fi

pass "--uninstall removes it"

# 7. A bad download fails without touching the existing install
export HOME="$T/home1"

if FZ_APP_DESIGNER_TARBALL="file://$T/nope.tgz" bash "$REPO/install.sh" >/dev/null 2>&1; then
  fail "bad URL succeeded"
fi

if [ ! -f "$HOME/.claude/skills/fz-app-designer/SKILL.md" ]; then
  fail "bad download broke the existing install"
fi

pass "failed download keeps the existing install"
