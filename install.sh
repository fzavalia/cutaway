#!/usr/bin/env bash
# Install the fz-app-designer Claude skill.
#
#   curl -fsSL https://raw.githubusercontent.com/fzavalia/fz-app-designer/main/install.sh | bash
#   curl -fsSL …/install.sh | bash -s -- --project       # this repo only: ./.claude/skills
#   curl -fsSL …/install.sh | bash -s -- --ref v0.1.0    # a tag or branch
#   curl -fsSL …/install.sh | bash -s -- --uninstall
#
# Environment overrides:
#   FZ_APP_DESIGNER_REPO=owner/repo     GitHub repo to download (default fzavalia/fz-app-designer)
#   FZ_APP_DESIGNER_TARBALL=<url>       exact tarball URL (any curl URL, file:// included)
#   FZ_APP_DESIGNER_SRC=<dir>           install from a local checkout, no download
#   CLAUDE_SKILLS_DIR=<dir>             where skills live (default ~/.claude/skills)
set -euo pipefail

NAME=fz-app-designer
REPO="${FZ_APP_DESIGNER_REPO:-fzavalia/fz-app-designer}"
REF=main
ROOT="${CLAUDE_SKILLS_DIR:-$HOME/.claude/skills}"
UNINSTALL=0

say() {
  printf '%s\n' "$*"
}

die() {
  printf 'fz-app-designer install: %s\n' "$*" >&2
  exit 1
}

while [ $# -gt 0 ]; do
  case "$1" in
    --project)
      ROOT="$PWD/.claude/skills"
      ;;
    --dir)
      if [ $# -lt 2 ]; then
        die "--dir needs a path"
      fi

      ROOT="$2"
      shift
      ;;
    --ref)
      if [ $# -lt 2 ]; then
        die "--ref needs a tag or branch"
      fi

      REF="$2"
      shift
      ;;
    --uninstall)
      UNINSTALL=1
      ;;
    -h|--help)
      say "usage: install.sh [--project | --dir <skills-dir>] [--ref <tag|branch>] [--uninstall]"
      exit 0
      ;;
    *)
      die "unknown option $1 (try --help)"
      ;;
  esac

  shift
done

DEST="$ROOT/$NAME"

if [ "$UNINSTALL" = 1 ]; then
  if [ ! -d "$DEST" ]; then
    die "not installed at $DEST"
  fi

  if [ ! -f "$DEST/SKILL.md" ]; then
    die "$DEST does not look like this skill; not removing it"
  fi

  rm -rf "$DEST"
  say "✓ removed $DEST"
  exit 0
fi

if ! command -v node >/dev/null 2>&1; then
  die "Node.js 20+ is required (https://nodejs.org)"
fi

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"

if ! [ "$NODE_MAJOR" -ge 20 ]; then
  die "Node.js 20+ is required (found $(node -v))"
fi

TMP="$(mktemp -d)"

trap 'rm -rf "$TMP"' EXIT

if [ -n "${FZ_APP_DESIGNER_SRC:-}" ]; then
  if [ ! -f "$FZ_APP_DESIGNER_SRC/skill/SKILL.md" ]; then
    die "$FZ_APP_DESIGNER_SRC has no skill/SKILL.md"
  fi

  cp -R "$FZ_APP_DESIGNER_SRC/skill" "$TMP/skill"
  FROM="$FZ_APP_DESIGNER_SRC"
else
  if ! command -v curl >/dev/null 2>&1; then
    die "curl is required"
  fi

  URL="${FZ_APP_DESIGNER_TARBALL:-https://codeload.github.com/$REPO/tar.gz/$REF}"

  mkdir "$TMP/src"

  if ! curl -fsSL "$URL" | tar -xz -C "$TMP/src" --strip-components=1; then
    die "could not download $URL"
  fi

  if [ ! -f "$TMP/src/skill/SKILL.md" ]; then
    die "$URL has no skill/SKILL.md"
  fi

  mv "$TMP/src/skill" "$TMP/skill"
  FROM="$URL"
fi

# The bundled CLI must run before we touch the existing install.
if ! node "$TMP/skill/bin/design.mjs" --help >/dev/null; then
  die "the downloaded CLI does not run on $(node -v)"
fi

mkdir -p "$ROOT"
NEW="$ROOT/.$NAME.new.$$"
OLD="$ROOT/.$NAME.old.$$"

rm -rf "$NEW"
mv "$TMP/skill" "$NEW"

if [ -e "$DEST" ]; then
  mv "$DEST" "$OLD"
fi

mv "$NEW" "$DEST"
rm -rf "$OLD"

VERSION="$(cat "$DEST/VERSION" 2>/dev/null || echo '?')"

say "✓ $NAME $VERSION installed to $DEST"
say "  from $FROM"
say ""
say "Start Claude Code in a project folder and try:"
say "  \"Design a todo app with a web UI, a REST API and Postgres\""
say ""
say "The skill drafts the design in ./docs/design and"
say "serves a live preview you can zoom into. CLI: node $DEST/bin/design.mjs --help"
