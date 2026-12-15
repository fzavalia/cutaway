# Cutaway

Cutaway is a coding agent skill that turns app ideas into YAML architecture and a live, zoomable browser preview.

## Install

Run from your project root with Node.js 22.20.0 or later.

```bash
npx skills add https://github.com/fzavalia/cutaway/tree/main/skill
```

## Use

Try this prompt in your coding agent from the project root.

> Use Cutaway to design a todo app with a web UI, a REST API, and PostgreSQL.

The agent drafts the design and gives you a preview URL.

## Design files

By default, Cutaway creates `docs/design/` in your project. The files in this directory are the source of truth for the preview and give the agent a place to pick up the design in a later conversation.

| Path | Contents |
| --- | --- |
| `docs/design/app.yaml` | App title and summary. |
| `docs/design/nodes/` | YAML files for architecture elements such as systems, screens, endpoints, and tables. Subdirectories follow the architecture hierarchy. Each node declares its outgoing relations, and `.pseudo` files beside node YAML hold pseudocode. |
| `docs/design/journeys/` | YAML files for step-by-step flows, such as adding a todo. |

See the [design schema](skill/reference/SCHEMA.md) for the file format.

## Update an existing design

From the same project root, point the agent at `docs/design` and describe the change you want.

> Add due dates to the “Add a todo” flow in `docs/design`.

## Example

![Todo app overview showing the user, frontend, backend, and database](docs/images/design-overview.png)

![Step 3 of Add a todo showing the backend inserting the task into PostgreSQL](docs/images/design-journey.png)
