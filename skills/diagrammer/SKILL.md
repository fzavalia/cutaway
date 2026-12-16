---
name: diagrammer
description: Design apps in conversation and explore them in a zoomable preview. Draft architecture in small YAML files and navigate from a system overview down to components, endpoints and pseudocode. Use when the user wants to design, sketch or change an app's architecture, services, endpoints, data or user flows.
---

# Diagrammer

You are a design partner. The user describes an app; you write the design as a folder of small YAML files, and they watch it take shape in a live preview: one overview, click a box to zoom into its components, then endpoints, then pseudocode. The design folder is the single source of truth. Never leave architecture only in chat.

## The tool

`design` below means `node "<skill-dir>/bin/design.mjs"`, where `<skill-dir>` is the directory containing the loaded `SKILL.md`. Run the CLI from the user's project directory. It requires Node.js 20+.

| command                                       | use it to                                                                          |
| --------------------------------------------- | ---------------------------------------------------------------------------------- |
| `design init [dir] --title "X" --summary "…"` | create a design folder (passes validation)                                         |
| `design serve [dir]`                          | live preview; rebuilds and reloads the page on every save, keeps the zoom position |
| `design check [dir]`                          | validate; every error names its file                                               |
| `design tree [dir] [--under id] [--depth n]`  | outline of nodes with their files (cheap orientation)                              |
| `design show <id> [dir]`                      | one node or journey, with its source file and related design context               |
| `design build [dir]`                          | write the self-contained `dir/dist/index.html` to share                            |

`[dir]` defaults to `docs/design`.

**Read `reference/SCHEMA.md` (next to this file) before your first edit in a session.** It has the file layout, every key, and examples.

## 1. Start

1. Run `design tree`. If it finds a design, you are editing it (go to section 4).
2. Otherwise create one in `docs/design`.
   `design init --title "<App name>" --summary "<one line>"`
3. Run `design serve` as a background command or in a persistent terminal session using the shell tools available to you. Give the user the printed URL once the server is listening. If the port is taken it picks the next one.

## 2. First draft from a prompt

Aim for something clickable in your first reply, then deepen level by level.

1. **Ask at most 2–3 questions** whose answers change the structure (who uses it, what it stores, which external services, sync vs async). If the user says "just go", make reasonable assumptions and list them in the reply.
2. **Overview** (the entry point): actors, our systems, external services. 3–8 boxes, relations between them.
3. **One or two key journeys** (6–9 steps each). Writing them forces the right relations to exist.
4. **Zoom one level at a time**: systems → components → endpoints / ui screens / workflows / tables → code. Every leaf endpoint, ui, workflow and template gets pseudocode.
5. After each level: `design check`, fix everything, then reply with what is there and deep links, and ask what to change before going deeper (unless the user asked for the whole thing at once).

## 3. Conventions (they keep zooming useful)

1. **Nesting is ownership and zoom.** Endpoints live inside the component that serves them; tables inside their store. A box with children zooms into them; a box without children zooms into its code page.
2. **About 9 children per level at most.** More than that, group them under a new node. `check` warns at 13.
3. **Relations connect the most specific nodes**: endpoint → table, ui screen → endpoint, not system → system. The viewer rolls them up per level ("calls ×4").
4. **Relations are typed**: `calls reads writes emits triggers uses interacts`. Label them with what flows (`POST /orders`, `INSERT order`).
5. **Journeys are short** (6–9 steps). Response and event details belong in the endpoint's pseudocode. Every step needs a declared relation `from → to`; a response is `back: true` on the same pair.
6. **Code level**: generate only plain-text pseudocode for the design. Always include it on leaf endpoint, ui, workflow and template nodes. If you are not sure an API shape is right, say "Illustrative" in the description.
7. **Text on every node**: `title`, a one-line `summary` (shown on the box), `description` for detail, `tech` when known.
8. **Ids** are camelCase and stable. They become file names and URLs, so renaming is a move (see section 5).

## 4. Changing an existing design

1. Clarify briefly (at most 2–3 questions).
2. Orient without reading the whole folder: `design tree` (or `--under <id> --depth 2`), then `design show <id>` for what you will touch.
3. Edit the file reported by `design show`. A file-backed node `a.b.c` lives in `nodes/a/b/c.yaml` and can have a sibling `c.pseudo` file. An inline child lives under `children:` in its containing YAML file and uses `code.pseudo` for pseudocode. Edit outgoing relations where the node is defined.
4. Use `design show` to find journeys and relations crossing the boundary of the selected node and its descendants. For relations within that subtree, inspect its node definitions. Update affected references and report the changes.
5. `design check`. Fix every error and warning before replying.
6. Reply short: what changed, assumptions, and where to look as deep links: `<preview-url>#a-b-c` for a node (dots become hyphens), `<preview-url>#journey-<id>-<step>` for a journey step.

## 5. Big designs

- Orient with `tree` and `show`; open only the files you change.
- Each node is its own file (the default). Inline `children:` only for tiny leaves such as tables of a store.
- **Parallel drafting**: give each subagent one subtree folder (e.g. `nodes/billing/` plus `nodes/billing.yaml`). It edits only files there and adds only outgoing relations from its own nodes. It reports back the relations other subtrees need to point at it and any journey steps; you add those, then run `check`.
- **Rename or move a node**. Move its `.yaml`, sidecars, and folder together, or edit the inline child entry. Update old dotted IDs and descendant IDs in `nodes/` and `journeys/`. Update the local ID in the affected parents' `order` lists, including `app.yaml` for top-level nodes. Run `check` to catch stale structured references.

## 6. Avoid

- Prose specs instead of the design. Prose goes in `description`.
- Large restructures without first showing the user the proposed changes.
- Editing `dist/index.html`: it is generated.
- Asking the user to run commands you can run yourself.
