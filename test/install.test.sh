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

# 8. Codex user install and a targeted uninstall that preserves Claude Code.
CODEX_USER="$HOME/.agents/skills/fz-app-designer"
CLAUDE_USER="$HOME/.claude/skills/fz-app-designer"

printf 'keep\n' > "$CLAUDE_USER/marker"
FZ_APP_DESIGNER_SRC="$REPO" bash "$REPO/install.sh" --target codex >/dev/null

if ! diff -qr "$REPO/skill" "$CODEX_USER"; then
  fail "Codex user install differs from the shared skill"
fi

if [ ! -f "$CLAUDE_USER/marker" ]; then
  fail "Codex user install replaced the Claude Code install"
fi

bash "$REPO/install.sh" --target codex --uninstall >/dev/null

if [ -e "$CODEX_USER" ] || [ ! -f "$CLAUDE_USER/marker" ]; then
  fail "targeted Codex uninstall"
fi

pass "Codex user install and uninstall use ~/.agents/skills"

# 9. Both user installs reuse the downloaded bundle.
FZ_APP_DESIGNER_TARBALL="file://$T/repo.tgz" bash "$REPO/install.sh" --target both >/dev/null

if ! diff -qr "$CLAUDE_USER" "$CODEX_USER"; then
  fail "both user installs must contain the same bundle"
fi

bash "$REPO/install.sh" --target both --uninstall >/dev/null

if [ -e "$CLAUDE_USER" ] || [ -e "$CODEX_USER" ]; then
  fail "both user installs were not removed"
fi

pass "both user installs share a bundle and can be removed together"

# 10. Piped Codex project install followed by a dual-target upgrade.
CLAUDE_PROJECT="$PWD/.claude/skills/fz-app-designer"
CODEX_PROJECT="$PWD/.agents/skills/fz-app-designer"

FZ_APP_DESIGNER_TARBALL="file://$T/repo.tgz" bash -s -- --project --target codex < "$REPO/install.sh" >/dev/null

if [ ! -f "$CODEX_PROJECT/SKILL.md" ] || [ -e "$CLAUDE_PROJECT" ] || [ -e "$CODEX_USER" ]; then
  fail "Codex project install wrote to the wrong location"
fi

printf 'stale\n' > "$CODEX_PROJECT/stale.txt"
FZ_APP_DESIGNER_SRC="$REPO" bash "$REPO/install.sh" --target both --project >/dev/null

if ! diff -qr "$REPO/skill" "$CLAUDE_PROJECT" || ! diff -qr "$REPO/skill" "$CODEX_PROJECT"; then
  fail "both project installs must upgrade to the shared bundle"
fi

if [ -e "$CLAUDE_USER" ] || [ -e "$CODEX_USER" ]; then
  fail "both project install also installed globally"
fi

bash "$REPO/install.sh" --target claude --project --uninstall >/dev/null

if [ -e "$CLAUDE_PROJECT" ] || [ ! -f "$CODEX_PROJECT/SKILL.md" ]; then
  fail "targeted Claude Code project uninstall"
fi

bash "$REPO/install.sh" --target both --project --uninstall >/dev/null

if [ -e "$CODEX_PROJECT" ]; then
  fail "both project uninstall did not remove the remaining install"
fi

pass "project installs and uninstalls respect each target"

# 11. Explicit custom destination and argument validation.
CUSTOM_SKILLS="$T/custom skills"

FZ_APP_DESIGNER_SRC="$REPO" env -u HOME bash "$REPO/install.sh" --target codex --dir "$CUSTOM_SKILLS" >/dev/null

if ! diff -qr "$REPO/skill" "$CUSTOM_SKILLS/fz-app-designer"; then
  fail "custom install differs from the shared skill"
fi

env -u HOME bash "$REPO/install.sh" --target codex --dir "$CUSTOM_SKILLS" --uninstall >/dev/null

if [ -e "$CUSTOM_SKILLS/fz-app-designer" ]; then
  fail "custom uninstall"
fi

if bash "$REPO/install.sh" --target other >/dev/null 2>&1; then
  fail "invalid target accepted"
fi

if bash "$REPO/install.sh" --target both --dir "$CUSTOM_SKILLS" >/dev/null 2>&1; then
  fail "two targets accepted for a single custom path"
fi

CLAUDE_OVERRIDE="$T/claude override"

FZ_APP_DESIGNER_SRC="$REPO" env -u HOME CLAUDE_SKILLS_DIR="$CLAUDE_OVERRIDE" bash "$REPO/install.sh" >/dev/null

if ! diff -qr "$REPO/skill" "$CLAUDE_OVERRIDE/fz-app-designer"; then
  fail "Claude Code user directory override differs from the shared skill"
fi

pass "custom destinations work without HOME and target validation rejects invalid options"

# 12. A blocked second target leaves the existing first target intact.
mkdir "$T/blocked-project"
cd "$T/blocked-project"

FZ_APP_DESIGNER_SRC="$REPO" env -u HOME bash "$REPO/install.sh" --target claude --project >/dev/null
printf 'previous Claude install\n' > .claude/skills/fz-app-designer/marker
touch .agents

if FZ_APP_DESIGNER_SRC="$REPO" bash "$REPO/install.sh" --target both --project >"$T/install.log" 2>&1; then
  fail "install succeeded with a blocked second destination"
fi

if [ ! -f .claude/skills/fz-app-designer/marker ] || [ -e .claude/skills/.fz-app-designer.install ]; then
  fail "staging failure disturbed the first target"
fi

pass "a blocked destination leaves the existing install intact"

# 13. Fail the final move for Codex after the Claude replacement has succeeded.
cd "$T/proj"
FZ_APP_DESIGNER_SRC="$REPO" bash "$REPO/install.sh" --target both --project >/dev/null
printf 'previous Claude install\n' > "$CLAUDE_PROJECT/marker"
printf 'previous Codex install\n' > "$CODEX_PROJECT/marker"

REAL_MV="$(command -v mv)"
mkdir "$T/failing-move"
cat > "$T/failing-move/mv" <<'SH'
#!/usr/bin/env bash
if [ "${1:-}" = -- ] && [ "${2:-}" = "$FAIL_INSTALL_SOURCE" ] && [ "${3:-}" = "$FAIL_INSTALL_DEST" ]; then
  exit 1
fi

exec "$REAL_MV" "$@"
SH
chmod +x "$T/failing-move/mv"

if PATH="$T/failing-move:$PATH" REAL_MV="$REAL_MV" \
  FAIL_INSTALL_SOURCE="$PWD/.agents/skills/.fz-app-designer.install/new" FAIL_INSTALL_DEST="$CODEX_PROJECT" \
  FZ_APP_DESIGNER_SRC="$REPO" bash "$REPO/install.sh" --target both --project >"$T/install.log" 2>&1; then
  fail "install succeeded despite a simulated promotion failure"
fi

if ! grep -Fq "could not install to $CODEX_PROJECT" "$T/install.log"; then
  fail "install failed before reaching the simulated promotion failure"
fi

if [ ! -f "$CLAUDE_PROJECT/marker" ] || [ ! -f "$CODEX_PROJECT/marker" ]; then
  fail "rollback did not restore both previous installations"
fi

if [ -e .claude/skills/.fz-app-designer.install ] || [ -e .agents/skills/.fz-app-designer.install ]; then
  fail "rollback left staging directories behind"
fi

pass "a failed second promotion restores both previous installations"
