import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bundle } from './bundle.mjs'

const repo = join(dirname(fileURLToPath(import.meta.url)), '..')
const bundledPath = 'skills/diagrammer/bin/design.mjs'
const temp = mkdtempSync(join(tmpdir(), 'diagrammer-bundle-'))
const rebuilt = join(temp, 'design.mjs')

try {
  await bundle(rebuilt)

  const existing = readFileSync(join(repo, bundledPath))

  if (!existing.equals(readFileSync(rebuilt))) {
    console.error(
      `::error file=${bundledPath}::The bundled CLI is out of date. Run npm run bundle and commit the regenerated file.`,
    )
    process.exitCode = 1
  }
} finally {
  rmSync(temp, { recursive: true, force: true })
}
