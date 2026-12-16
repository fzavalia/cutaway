# Diagrammer

Diagrammer is an agent skill for designing app architecture in YAML and exploring it in a zoomable browser preview.

## Project structure

- `src/` contains the CLI, design loader and validator, HTML builder, and live preview server.
- `skills/diagrammer/` contains the installable skill, bundled CLI, viewer assets, and [design schema](skills/diagrammer/reference/SCHEMA.md).
- `docs/design/` contains the sample todo app design. Its `app.yaml` describes the app, `nodes/` holds architecture nodes and pseudocode, and `journeys/` holds guided flows.
- `scripts/` contains the CLI bundling script.
- `test/` contains the automated tests.

## Local design preview

From the repository root, run with Node.js 20 or later:

```bash
node skills/diagrammer/bin/design.mjs serve docs/design
```

Open the URL printed in the terminal. The preview reloads when you save changes to the design.
