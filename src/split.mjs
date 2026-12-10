// Writes a normalized design (see load.mjs) as a sharded design folder: every node gets its own file.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve, relative, isAbsolute, sep } from 'node:path'
import { Document } from 'yaml'

const toYaml = obj => {
  const doc = new Document(obj)

  for (const k of ['relations', 'steps', 'order', 'journeyOrder']) {
    const seq = doc.get(k, true)

    if (!seq?.items) {
      continue
    }

    if (k === 'order' || k === 'journeyOrder') {
      seq.flow = true
    } else {
      for (const item of seq.items) {
        item.flow = true
      }
    }
  }

  return doc.toString({
    lineWidth: 0,
    flowCollectionPadding: true,
  })
}

const differs = ids => ids.join() !== [...ids].sort().join()

export function writeSharded(design, outDir) {
  const written = []

  const write = (rel, text) => {
    const p = join(outDir, rel)
    // Ids become paths: never write outside outDir (validate() rejects such ids; this is a backstop).
    const up = relative(resolve(outDir), resolve(p))

    if (!up || up === '..' || up.startsWith('..' + sep) || isAbsolute(up)) {
      throw new Error(`refusing to write outside ${outDir}: ${rel}`)
    }

    mkdirSync(join(p, '..'), { recursive: true })
    writeFileSync(p, text)
    written.push(rel)
  }

  const outgoing = new Map()

  for (const r of design.relations ?? []) {
    if (!outgoing.has(r.from)) {
      outgoing.set(r.from, [])
    }

    outgoing.get(r.from).push({
      to: r.to,
      kind: r.kind,
      ...(r.label !== undefined && { label: r.label }),
    })
  }

  const tops = (design.nodes ?? []).map(n => n.id)
  const app = {
    title: design.title,
    summary: design.summary,
  }

  if (design.ordered || differs(tops)) {
    app.order = tops
  }

  const jids = (design.journeys ?? []).map(j => j.id)

  if (differs(jids)) {
    app.journeyOrder = jids
  }

  write('app.yaml', toYaml(app))

  const node = (n, parentPath) => {
    const path = [...parentPath, n.id]
    const fullId = path.join('.')
    const base = join('nodes', ...path)
    const o = {}

    for (const k of ['kind', 'title', 'summary', 'tech', 'status', 'description']) {
      if (n[k] !== undefined) {
        o[k] = n[k]
      }
    }

    const kids = (n.children ?? []).map(c => c.id)

    if (n.ordered || differs(kids)) {
      o.order = kids
    }

    if (outgoing.has(fullId)) {
      o.relations = outgoing.get(fullId)
    }

    write(base + '.yaml', toYaml(o))

    if (n.code?.pseudo) {
      write(base + '.pseudo', n.code.pseudo)
    }

    if (n.code?.snippet) {
      write(`${base}.snippet.${n.code.snippet.lang}`, n.code.snippet.source)
    }

    for (const c of n.children ?? []) {
      node(c, path)
    }
  }

  for (const n of design.nodes ?? []) {
    node(n, [])
  }

  for (const j of design.journeys ?? []) {
    const o = {
      title: j.title,
      ...(j.actor !== undefined && { actor: j.actor }),
      steps: j.steps,
    }

    write(join('journeys', j.id + '.yaml'), toYaml(o))
  }

  write('.gitignore', 'dist/\n')

  return written
}
