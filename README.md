# Diagrammer

Diagrammer is a coding agent skill that turns app ideas into a YAML design you can explore in a live browser preview. Start with a system overview, zoom into screens and API endpoints, and follow user journeys to see how the pieces interact. As your design evolves, the preview reloads when the YAML files change.

[Open the interactive demo](https://fzavalia.github.io/diagrammer/)

![Todo app overview showing the user, frontend, backend, and database](docs/images/design-overview.png)

![Step 3 of Add a todo showing the backend inserting the task into PostgreSQL](docs/images/design-journey.png)

## Install

Run from your project root with Node.js 22.20.0 or later.

```bash
npx skills add fzavalia/diagrammer
```

## Use

Try this prompt in your coding agent from the project root.

> Use Diagrammer to design a todo app with a web UI, a REST API, and PostgreSQL.

The agent drafts the design and gives you a preview URL.

To update an existing design, point the agent at `docs/design` from the same project root and describe the change you want.

> Add due dates to the “Add a todo” flow in `docs/design`.

## Output

By default, Diagrammer creates `docs/design/` in your project. The files in this directory are the source of truth for the preview and give the agent a place to pick up the design in a later conversation.

See the [design schema](skills/diagrammer/reference/SCHEMA.md) for the file format.
