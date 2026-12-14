#!/usr/bin/env bash
# Install the app-design-skill skill for Claude Code, Codex, or both.
#
#   curl -fsSL …/install.sh | bash -s -- --target both
#   curl -fsSL …/install.sh | bash -s -- --target codex --project
#   curl -fsSL …/install.sh | bash -s -- --target claude --ref v0.1.0
#   curl -fsSL …/install.sh | bash -s -- --target both --uninstall
#
# Environment overrides:
#   APP_DESIGN_SKILL_REPO=owner/repo     GitHub repo to download (default fzavalia/app-design-skill)
#   APP_DESIGN_SKILL_TARBALL=<url>       exact tarball URL (any curl URL, file:// included)
#   APP_DESIGN_SKILL_SRC=<dir>           install from a local checkout, no download
#   CLAUDE_SKILLS_DIR=<dir>             user-level Claude Code skills (default ~/.claude/skills)
set -euo pipefail

NAME=app-design-skill
REPO="${APP_DESIGN_SKILL_REPO:-${FZ_APP_DESIGNER_REPO:-fzavalia/app-design-skill}}"
TARBALL="${APP_DESIGN_SKILL_TARBALL:-${FZ_APP_DESIGNER_TARBALL:-}}"
SOURCE_DIR="${APP_DESIGN_SKILL_SRC:-${FZ_APP_DESIGNER_SRC:-}}"
REF=main
TARGET=claude
CUSTOM_ROOT=
PROJECT=0
UNINSTALL=0

say() {
  printf '%s\n' "$*"
}

die() {
  printf 'app-design-skill install: %s\n' "$*" >&2
  exit 1
}

while [ $# -gt 0 ]; do
  case "$1" in
    --target)
      case "${2:-}" in
        claude|codex|both)
          TARGET="$2"
          ;;
        *)
          die "--target needs claude, codex, or both"
          ;;
      esac

      shift
      ;;
    --project)
      PROJECT=1
      CUSTOM_ROOT=
      ;;
    --dir)
      if [ -z "${2:-}" ]; then
        die "--dir needs a path"
      fi

      CUSTOM_ROOT="$2"
      PROJECT=0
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
      say "usage: install.sh [--target claude|codex|both] [--project | --dir <skills-dir>] [--ref <tag|branch>] [--uninstall]"
      say "The default target is claude. --dir overrides the path for a single target."
      exit 0
      ;;
    *)
      die "unknown option $1 (try --help)"
      ;;
  esac

  shift
done

if [ -n "$CUSTOM_ROOT" ]; then
  if [ "$TARGET" = both ]; then
    die "--dir requires a single target"
  fi

  ROOTS=("$CUSTOM_ROOT")
else
  if [ "$PROJECT" = 1 ]; then
    CLAUDE_ROOT="$PWD/.claude/skills"
    CODEX_ROOT="$PWD/.agents/skills"
  else
    if [ "$TARGET" != codex ]; then
      CLAUDE_ROOT="${CLAUDE_SKILLS_DIR:-${HOME:?HOME is required for a user install}/.claude/skills}"
    fi

    if [ "$TARGET" != claude ]; then
      CODEX_ROOT="${HOME:?HOME is required for a user install}/.agents/skills"
    fi
  fi

  case "$TARGET" in
    claude)
      ROOTS=("$CLAUDE_ROOT")
      ;;
    codex)
      ROOTS=("$CODEX_ROOT")
      ;;
    both)
      ROOTS=("$CLAUDE_ROOT" "$CODEX_ROOT")
      ;;
  esac
fi

if [ "$UNINSTALL" = 1 ]; then
  INSTALLED=()

  for ROOT in "${ROOTS[@]}"; do
    DEST="$ROOT/$NAME"

    if [ ! -e "$DEST" ] && [ ! -L "$DEST" ]; then
      continue
    fi

    if [ ! -f "$DEST/SKILL.md" ]; then
      die "$DEST does not look like this skill; not removing it"
    fi

    INSTALLED+=("$DEST")
  done

  if [ "${#INSTALLED[@]}" = 0 ]; then
    die "$NAME is not installed for the selected target"
  fi

  for DEST in "${INSTALLED[@]}"; do
    rm -rf "$DEST"
    say "✓ removed $DEST"
  done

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
STAGES=()
PROMOTING=0
COMMITTED=0

cleanup_install() {
  local status="$1"
  local index stage dest

  for ((index = ${#STAGES[@]} - 1; index >= 0; index--)); do
    stage="${STAGES[index]}"
    dest="${stage%/*}/$NAME"

    if [ "$PROMOTING" = 1 ] && [ "$COMMITTED" = 0 ]; then
      # After staging completes, a missing candidate means it was promoted.
      if [ ! -e "$stage/new" ] && ! mv -- "$dest" "$stage/new"; then
        printf 'app-design-skill install: could not move the new install at %s; staging kept at %s\n' "$dest" "$stage" >&2
        status=1
        continue
      fi

      if [ -e "$stage/old" ] || [ -L "$stage/old" ]; then
        if [ -e "$dest" ] || [ -L "$dest" ] || ! mv -- "$stage/old" "$dest"; then
          printf 'app-design-skill install: could not restore %s; previous install kept at %s\n' "$dest" "$stage/old" >&2
          status=1
          continue
        fi
      fi
    fi

    if ! rm -rf -- "$stage"; then
      status=1
    fi
  done

  rm -rf -- "$TMP" || status=1
  exit "$status"
}

trap 'cleanup_install "$?"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if [ -n "$SOURCE_DIR" ]; then
  if [ ! -f "$SOURCE_DIR/skill/SKILL.md" ]; then
    die "$SOURCE_DIR has no skill/SKILL.md"
  fi

  cp -R "$SOURCE_DIR/skill" "$TMP/skill"
  FROM="$SOURCE_DIR"
else
  if ! command -v curl >/dev/null 2>&1; then
    die "curl is required"
  fi

  URL="${TARBALL:-https://codeload.github.com/$REPO/tar.gz/$REF}"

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

# Stage every destination before moving any active installation.
for ROOT in "${ROOTS[@]}"; do
  if ! mkdir -p -- "$ROOT"; then
    die "could not create skills directory $ROOT"
  fi

  if [ -n "${STAGES[0]:-}" ] && [ "$ROOT" -ef "${STAGES[0]}/.." ]; then
    continue
  fi

  STAGE="$ROOT/.$NAME.install"

  if ! mkdir -- "$STAGE"; then
    die "could not reserve staging directory $STAGE"
  fi

  STAGES+=("$STAGE")

  if ! cp -R -- "$TMP/skill" "$STAGE/new"; then
    die "could not stage $ROOT/$NAME"
  fi
done

PROMOTING=1

for STAGE in "${STAGES[@]}"; do
  DEST="${STAGE%/*}/$NAME"

  if [ -e "$DEST" ] || [ -L "$DEST" ]; then
    if ! mv -- "$DEST" "$STAGE/old"; then
      die "could not move the existing install at $DEST"
    fi
  fi

  if ! mv -- "$STAGE/new" "$DEST"; then
    die "could not install to $DEST"
  fi
done

COMMITTED=1

for STAGE in "${STAGES[@]}"; do
  DEST="${STAGE%/*}/$NAME"
  VERSION="$(cat "$DEST/VERSION" 2>/dev/null || echo '?')"

  say "✓ $NAME $VERSION installed to $DEST"
  say "  CLI: node \"$DEST/bin/design.mjs\" --help"
done

say "  from $FROM"
say ""

if [ "$TARGET" != codex ]; then
  say "Claude Code: /$NAME Design a todo app"
fi

if [ "$TARGET" != claude ]; then
  say "Codex: \$$NAME Design a todo app"
fi

say ""
say "The skill drafts your design in ./docs/design and serves a live preview."
