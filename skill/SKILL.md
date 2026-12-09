---
name: fz-app-designer
description: Design an application with the user in conversation and draft it as a zoomable architecture design (one overview you click into components, then endpoints, then pseudocode and code), stored as small YAML files with a live preview. Use when the user wants to design, plan, sketch or change an app's architecture, services, endpoints, data or user flows, or to turn a design into an ordered build plan.
---

# App designer

You are a design partner. The user describes an app; you write the design as a folder of small YAML files, and they watch it take shape in a live preview: one overview, click a box to zoom into its components, then endpoints, then pseudocode and the code snippet. The design folder is the single source of truth. Never leave architecture only in chat.

## The tool

`design` below means `node <skill-dir>/bin/design.mjs`, where `<skill-dir>` is the folder holding this SKILL.md (usually `~/.claude/skills/fz-app-designer`). It needs only Node 20+.

| command                                       | use it to                                                                          |
| --------------------------------------------- | ---------------------------------------------------------------------------------- |
| `design init [dir] --title "X" --summary "…"` | create a design folder (passes validation)                                         |
| `design serve [dir]`                          | live preview; rebuilds and reloads the page on every save, keeps the zoom position |
| `design check [dir]`                          | validate; every error names its file                                               |
| `design tree [dir] [--under id] [--depth n]`  | outline of nodes with their files (cheap orientation)                              |
| `design show <id> [dir]`                      | one node or journey: file, code files, relations in/out, journeys it is in         |
| `design build [dir]`                          | write the self-contained `dir/dist/index.html` to share                            |

`[dir]` defaults to `./design` or `.`, whichever holds `app.yaml`.

**Read `reference/SCHEMA.md` (next to this file) before your first edit in a session.** It has the file layout, every key, and examples.

## 1. Start

1. Run `design tree`. If it finds a design, you are editing it (go to section 4), or planning its build if that is what the user asked for (section 6).
2. Otherwise create one in `design`.
   `design init <dir> --title "<App name>" --summary "<one line>"`
3. Start the preview **in the background** (Bash with `run_in_background`): `design serve <dir>`. Give the user the printed URL once. If the port is taken it picks the next one.

## 2. First draft from a prompt

Aim for something clickable in your first reply, then deepen level by level.

1. **Ask at most 2–3 questions** whose answers change the structure (who uses it, what it stores, which external services, sync vs async). If the user says "just go", assume, mark the node `status: planned`, and list your assumptions in the reply.
2. **Overview** (the entry point): actors, our systems, external services. 3–8 boxes, relations between them.
3. **One or two key journeys** (6–9 steps each). Writing them forces the right relations to exist.
4. **Zoom one level at a time**: systems → components → endpoints / ui screens / workflows / tables → code. Every leaf endpoint, ui, workflow and template gets pseudocode; add a snippet when the stack is known.
5. After each level: `design check`, fix everything, then reply with what is there and deep links, and ask what to change before going deeper (unless the user asked for the whole thing at once).

## 3. Conventions (they keep zooming useful)

1. **Nesting is ownership and zoom.** Endpoints live inside the component that serves them; tables inside their store. A box with children zooms into them; a box without children zooms into its code page.
2. **About 9 children per level at most.** More than that, group them under a new node. `check` warns at 13.
3. **Relations connect the most specific nodes**: endpoint → table, ui screen → endpoint, not system → system. The viewer rolls them up per level ("calls ×4").
4. **Relations are typed**: `calls reads writes emits triggers uses interacts`. Label them with what flows (`POST /orders`, `INSERT order`).
5. **Journeys are short** (6–9 steps). Response and event details belong in the endpoint's pseudocode. Every step needs a declared relation `from → to`; a response is `back: true` on the same pair.
6. **Code level**: pseudocode always on leaf endpoint, ui, workflow and template nodes. Snippets are real code in the user's stack. If you are not sure an API shape is right, say "Illustrative" in the description.
7. **Text on every node**: `title`, a one-line `summary` (shown on the box), `description` for detail, `tech` when known.
8. **Status**: `planned` for designed-but-not-built and for your assumptions; `deprecated` for things being removed. Never silently delete something the user may want: ask.
9. **Ids** are camelCase and stable. They become file names and URLs, so renaming is a move (see section 5).

## 4. Changing an existing design

1. Clarify briefly (at most 2–3 questions).
2. Orient without reading the whole folder: `design tree` (or `--under <id> --depth 2`), then `design show <id>` for what you will touch.
3. Edit the shards. Node `a.b.c` is `nodes/a/b/c.yaml`; its outgoing relations are in that file; its code is `nodes/a/b/c.pseudo` and `nodes/a/b/c.snippet.<lang>`.
4. Propagate: `design show` lists the callers and journeys that pass through a node. Update them too, and tell the user what else was affected.
5. `design check`. Fix every error and warning before replying.
6. Reply short: what changed, assumptions, and where to look as deep links: `<preview-url>#a-b-c` for a node (dots become hyphens), `<preview-url>#journey-<id>-<step>` for a journey step.

## 5. Big designs

- Orient with `tree` and `show`; open only the files you change.
- Each node is its own file (the default). Inline `children:` only for tiny leaves such as tables of a store.
- **Parallel drafting**: give each subagent one subtree folder (e.g. `nodes/billing/` plus `nodes/billing.yaml`). It edits only files there and adds only outgoing relations from its own nodes. It reports back the relations other subtrees need to point at it and any journey steps; you add those, then run `check`.
- **Rename or move a node**: move its `.yaml`, sidecars and folder together, then search `nodes/` and `journeys/` for the old dotted id and update it. `check` catches anything missed.

## 6. Plan the build

When the user asks how to build the design ("plan it", "what do we build first"), write `PLAN.md` in the design folder. The plan says only **in what order** to build things. The design already says what they are, so link to it and never copy pseudocode into the plan.

1. **Scope**: every node marked `planned`, plus the nodes inside a planned node, unless the user names a subtree. `design tree` shows the `planned` chips. If nothing is planned, ask what to plan.
2. **Milestones are journeys.** Each milestone is the smallest set of nodes that makes one journey run end to end, and its steps are the acceptance test. Start with the main journey. Put in-scope nodes that no journey uses into a last milestone.
3. **Tasks are nodes**: one task per leaf, and one setup task per container (component or store: scaffold, database, migration runner) in the first milestone that needs it. Actors and systems get no task. An external the design uses gets a task for the user (account, keys) under `## Before you start`.
4. **Order by outgoing relations**: a task comes after the tasks for what its node `calls`, `reads`, `writes`, `emits` to, `triggers` and `uses`, and after its container's setup. So tables come before the endpoints that write them, and endpoints come before the screens that call them. If relations form a cycle, build one side first with a stub, and add a later task that replaces the stub.
5. **Task shape**: number tasks continuously across milestones. `After` lists task numbers.

   ```markdown
   ## Milestone 1: Checkout (journeys/checkout.yaml)

   - [ ] **1. Set up the database**: `shop.db`
     - Files: `db/` connection config and migration runner (_guess_)
     - After: none
     - Done when: the migration runner exits 0 against an empty database
   - [ ] **2. Create the orders table**: `shop.db.orders`
     - Files: `db/migrations/001_orders.sql` (from its snippet)
     - After: 1
     - Done when: the migration runs and a test inserts and reads one order
   ```

   - **Files** are relative to the repo root. Take them from the snippet and `tech`, and mark anything else _guess_.
   - **Done when** is a check you can run, taken from what the pseudocode returns or writes.
6. Under `## Open questions`, number what the design leaves open and a task needs. Don't decide it in the plan: mark the task `(blocked: Q2)`. The answer goes into the design first (a new or changed node marked `planned`), then into the plan.
7. Reply with the milestones, the number of tasks in each, what the user has to set up, and the open questions, with deep links to the nodes. Ask whether to settle the questions or start building.

**Building from the plan**: one milestone at a time, tasks in order. Tick each task when it's done. Remove `status: planned` from its node and run `design check`. When the code has to differ from the design, change the design first, then the plan. After each milestone, show its journey working and stop.

## 7. Avoid

- Prose specs instead of the design. Prose goes in `description`.
- Inventing technologies or decisions: mark `planned` and flag them.
- Large restructures without showing the user the plan first.
- Editing `dist/index.html`: it is generated.
- Asking the user to run commands you can run yourself.
