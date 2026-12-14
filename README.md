# fz-app-designer

An Agent Skill for Claude Code and Codex that designs an app with you in conversation and drafts it as a **zoomable design**. You start at one overview, click a system to see its components, click again for endpoints, screens and tables, and at the bottom you see the pseudocode. Guided journeys step through a flow and zoom to each step.

The design is a folder of small YAML files that mirrors the node tree, so agents edit one small file at a time, even on big projects. A live preview reloads on every change.

## Install

```bash
curl -fsSL https://raw.githubusercontent.com/fzavalia/fz-app-designer/main/install.sh | bash -s -- --target both
```

Choose `--target claude` for Claude Code, `--target codex` for Codex, or `--target both` for both. The installer defaults to Claude Code when you omit `--target`.

For a dual install, the installer stages both copies before replacing either and restores the previous installs if a replacement fails.

| Host        | User install       | With `--project`   |
| ----------- | ------------------ | ------------------ |
| Claude Code | `~/.claude/skills` | `./.claude/skills` |
| Codex       | `~/.agents/skills` | `./.agents/skills` |

- Add `--project` and run the installer from the project root to install there.
- Add `--ref v0.1.0` to install a tag or branch.
- Add `--uninstall` with the same target and scope to remove the skill.
- Use `--dir <skills-dir>` for a custom destination with a single target.

Requires Node.js 20+. The CLI ships as a single bundled file.

Until the GitHub repo is published, install from a checkout. Run this from your project folder with the path to the checkout:

```bash
FZ_APP_DESIGNER_SRC=/path/to/fz-app-designer bash /path/to/fz-app-designer/install.sh --target both
```

## Use

Open Claude Code or Codex in the project you want to design and ask:

> Design a todo app with a web UI, a REST API and Postgres

To invoke the skill directly, use `/fz-app-designer` in Claude Code or mention `$fz-app-designer` in the Codex CLI or IDE extension.

The agent asks up to three questions and runs `init` for a new design. It starts the live preview and gives you its URL. It then drafts the overview and a key journey, and goes down one level at a time. Ask for changes in plain words, such as "add a refunds endpoint", "split the API into two services" or "show me the checkout journey". The preview follows each change.

In the viewer:

- click a card to zoom in; use the back button, the breadcrumbs or `Esc` to zoom out;
- the sidebar's **Explore** tab is an outline of every node; `/` jumps to any node;
- the **Journeys** tab runs a guided tour, with Previous/Next step or `←`/`→` to step through it;
- `+`/`-`/`0` (or pinch) zoom the canvas;
- every view has a link (`#shop-api-createOrder`, `#journey-checkout-3`).

## The design folder

```
docs/design/
  app.yaml                      title, summary, order
  nodes/shop.yaml               node "shop"
  nodes/shop/api.yaml           node "shop.api" (nesting = zoom levels)
  nodes/shop/api/createOrder.yaml
  nodes/shop/api/createOrder.pseudo        Pseudocode
  journeys/checkout.yaml
```

Full format: [`skill/reference/SCHEMA.md`](skill/reference/SCHEMA.md).

If you are upgrading an existing design, move any `<id>.snippet.<lang>` files outside the design folder and remove any inline `code.snippet` fields. For nodes that still need pseudocode, write it in `<id>.pseudo` next to the node YAML or in `code.pseudo` for an inline child. Run `design check` afterward.

## CLI

You can run the CLI directly from any project folder. For a user install, run the command for your host.

```bash
# Claude Code
node "$HOME/.claude/skills/fz-app-designer/bin/design.mjs" --help

# Codex
node "$HOME/.agents/skills/fz-app-designer/bin/design.mjs" --help
```

For a project install, run from the project root and use `./.claude/skills` or `./.agents/skills` in place of the user skills directory.

| command                               |                                                 |
| ------------------------------------- | ----------------------------------------------- |
| `init [dir] --title "X"`              | create a design folder                          |
| `serve [dir] [--port 4173]`           | live preview, reloads on every save             |
| `check [dir]`                         | validate (errors name the file)                 |
| `build [dir] [-o out.html]`           | self-contained `dist/index.html` to share       |
| `tree [dir] [--under id] [--depth n]` | outline with file paths                         |
| `show <id> [dir]`                     | one node or journey: files, relations, journeys |

## Develop

```bash
npm i
npm test               # bundles src/ → skill/bin/design.mjs, then unit tests (loader, validation, live server, bundle)
npm run test:install   # installs into throwaway HOMEs through every install path
```

- `src/` holds the CLI sources. `skill/` is exactly what gets installed.
- `skill/bin/design.mjs` is generated by `npm run bundle` and committed, so installing needs no `npm install`. A unit test fails if it is out of date.
- The viewer source lives in `skill/bin/viewer.html`, `viewer.css`, and `viewer.js`. The CLI inlines the CSS and JS when it renders the page.

To release, push to GitHub as `fzavalia/fz-app-designer` (or set `FZ_APP_DESIGNER_REPO` and change the URL above), then bump `skill/VERSION` and tag.

## History

This grew out of a LikeC4 attempt. LikeC4 had no single entry point and no code level, and its drill-down links were wired by hand without validation.
