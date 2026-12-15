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

The agent drafts the design and gives you a preview URL. Ask for changes in the same conversation.

## Example

![Todo app overview showing the user, frontend, backend, and database](docs/images/design-overview.png)

![Step 3 of Add a todo showing the backend inserting the task into PostgreSQL](docs/images/design-journey.png)
