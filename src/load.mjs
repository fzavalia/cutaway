// Loads a design from a sharded directory (design/app.yaml + nodes/ + journeys/).
// Returns { design, loc, errors }:
//   design: the normalized object the validator and the viewer use
//           { title, summary, ordered?, nodes: [tree], relations: [{from,to,kind,label}], journeys: [...] }
//           (ordered: true on the design or a node when its `order` pins the children's layout)
//   loc:    where each thing was written, so errors can name the file
//           { nodes: Map(fullId → file), relations: [{ file, where }], journeys: Map(id → file), app: file }
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, relative, basename, resolve } from 'node:path'
import { parse } from 'yaml'

const REL_KEYS = ['to', 'kind', 'label']
const STEP_KEYS = ['from', 'to', 'label', 'back']
const JOURNEY_KEYS = ['id', 'title', 'actor', 'steps']
const APP_KEYS = ['title', 'summary', 'order', 'journeyOrder']
const SNIPPET_RE = /^(.+)\.snippet\.([A-Za-z0-9+-]+)$/
const NODE_KEYS = [
  'id',
  'kind',
  'title',
  'summary',
  'description',
  'tech',
  'status',
  'order',
  'children',
  'relations',
  'code',
]

const isObj = v => v && typeof v === 'object' && !Array.isArray(v)

// stat without throwing: a file can vanish between readdir and stat (an editor's atomic save).
const isDir = p => {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}

const isFile = p => {
  try {
    return statSync(p).isFile()
  } catch {
    return false
  }
}

export function load(input) {
  const root = resolve(input)

  if (!existsSync(root)) {
    return {
      errors: [`${input}: not found`],
      design: null,
      loc: null,
    }
  }

  return loadDir(root)
}

// ── shared: node objects → normalized tree + relations ────────────────────
function makeCtx(root) {
  const errors = []
  const loc = { nodes: new Map(), relations: [], journeys: new Map(), app: null }
  const relations = []
  const rel = p => relative(root, p) || basename(p)

  const readYaml = path => {
    try {
      const doc = parse(readFileSync(path, 'utf8'), { uniqueKeys: true })

      return doc ?? {}
    } catch (e) {
      errors.push(`${rel(path)}: YAML error: ${e.message.split('\n')[0]}`)

      return null
    }
  }

  const unknownKeys = (obj, allowed, file, what) => {
    for (const k of Object.keys(obj)) {
      if (!allowed.includes(k)) {
        errors.push(`${file}: ${what}unknown key "${k}" (allowed: ${allowed.join(', ')})`)
      }
    }
  }

  // Normalize one node object (from a file or inline). Recurses into inline children.
  const node = (raw, id, parent, file, where) => {
    const fullId = parent ? `${parent}.${id}` : id
    const tag = where ? `${where} ` : ''

    if (!isObj(raw)) {
      errors.push(`${file}: ${tag}must be a mapping`)

      return null
    }

    unknownKeys(raw, NODE_KEYS, file, tag)

    if (loc.nodes.has(fullId)) {
      errors.push(`${file}: ${fullId} is already defined in ${loc.nodes.get(fullId)}`)
    } else {
      loc.nodes.set(fullId, file)
    }

    const out = { id }

    for (const k of ['kind', 'title', 'summary', 'description', 'tech', 'status']) {
      if (raw[k] !== undefined) {
        out[k] = raw[k]
      }
    }

    if (raw.code !== undefined) {
      out.code = raw.code
    }

    for (const [i, r] of (Array.isArray(raw.relations) ? raw.relations : []).entries()) {
      const w = `${tag}relations[${i}]`

      if (!isObj(r)) {
        errors.push(`${file}: ${w} must be a mapping like { to, kind, label }`)
        continue
      }

      unknownKeys(r, REL_KEYS, file, `${w} `)
      relations.push({
        from: fullId,
        to: r.to,
        kind: r.kind,
        ...(r.label !== undefined && { label: r.label }),
      })
      loc.relations.push({
        file,
        where: w,
      })
    }

    if (raw.relations !== undefined && !Array.isArray(raw.relations)) {
      errors.push(`${file}: ${tag}relations must be a list`)
    }

    const kids = []

    for (const [i, c] of (Array.isArray(raw.children) ? raw.children : []).entries()) {
      if (!isObj(c) || typeof c.id !== 'string') {
        errors.push(`${file}: ${tag}children[${i}] needs an id`)
        continue
      }

      const where = `${tag}children[${i}] (${c.id})`
      const k = node(c, c.id, fullId, file, where)

      if (k) {
        kids.push(normalized(k, file, `${where} order`, errors))
      }
    }

    if (raw.children !== undefined && !Array.isArray(raw.children)) {
      errors.push(`${file}: ${tag}children must be a list`)
    }

    return {
      out,
      kids,
      order: raw.order,
    }
  }

  return {
    errors,
    loc,
    relations,
    rel,
    readYaml,
    unknownKeys,
    node,
  }
}

// node() result + any extra children (from a folder) → the node object the validator and viewer use.
function normalized({ out, kids, order }, file, key, errors, more = []) {
  const ordered = applyOrder([...kids, ...more], order, file, key, errors)

  return {
    ...out,
    ...(ordered.length && { children: ordered }),
    // the viewer keeps a pinned order instead of arranging the cards by their wires
    ...(order !== undefined && { ordered: true }),
  }
}

// Put children in `order` (listed first, in that order), then the rest in their default order.
function applyOrder(kids, order, file, key, errors, what = 'child') {
  if (order === undefined) {
    return kids
  }

  const tag = `${file}: ${key}`

  if (!Array.isArray(order)) {
    errors.push(`${tag} must be a list of ${what} ids`)

    return kids
  }

  const byId = new Map(kids.map(k => [k.id, k]))
  const seen = new Set()

  for (const id of order) {
    if (seen.has(id)) {
      errors.push(`${tag} lists "${id}" twice`)
    } else if (!byId.has(id)) {
      errors.push(`${tag} lists "${id}", which is not a ${what} (have: ${[...byId.keys()].join(', ') || 'none'})`)
    }

    seen.add(id)
  }

  const listed = [...seen].filter(id => byId.has(id)).map(id => byId.get(id))
  const rest = kids.filter(k => !seen.has(k.id))

  return [...listed, ...rest]
}

function journey(raw, id, file, tag, ctx) {
  if (!isObj(raw)) {
    ctx.errors.push(`${file}: ${tag}must be a mapping`)

    return {
      id,
      steps: [],
    }
  }

  ctx.unknownKeys(raw, JOURNEY_KEYS, file, tag)

  if (raw.id !== undefined && raw.id !== id) {
    ctx.errors.push(`${file}: ${tag}id "${raw.id}" must match the file name "${id}"`)
  }

  const steps = Array.isArray(raw.steps) ? raw.steps : []

  if (!Array.isArray(raw.steps)) {
    ctx.errors.push(`${file}: ${tag}steps must be a list`)
  }

  for (const [i, s] of steps.entries()) {
    if (isObj(s)) {
      ctx.unknownKeys(s, STEP_KEYS, file, `${tag}steps[${i}] `)
    } else {
      ctx.errors.push(`${file}: ${tag}steps[${i}] must be a mapping like { from, to, label }`)
    }
  }

  return {
    id,
    title: raw.title,
    ...(raw.actor !== undefined && { actor: raw.actor }),
    steps,
  }
}

// ── sharded directory ─────────────────────────────────────────────────────
function loadDir(root) {
  const ctx = makeCtx(root)
  const appPath = join(root, 'app.yaml')

  if (!existsSync(appPath)) {
    return {
      design: null,
      loc: ctx.loc,
      errors: [
        `${relative(process.cwd(), root) || '.'}: no app.yaml (is this a design folder? run "init" to create one)`,
      ],
    }
  }

  const app = ctx.readYaml(appPath) ?? {}

  ctx.unknownKeys(app, APP_KEYS, 'app.yaml', '')
  ctx.loc.app = 'app.yaml'

  const listDir = d =>
    existsSync(d)
      ? readdirSync(d)
          .filter(f => !f.startsWith('.'))
          .sort()
      : []

  const readText = path => {
    try {
      return readFileSync(path, 'utf8')
    } catch (e) {
      ctx.errors.push(`${ctx.rel(path)}: cannot read (${e.code ?? e.message})`)

      return ''
    }
  }

  // Read every node file in folder `dir`, whose nodes have parent `parent`.
  const readFolder = (dir, parent) => {
    const entries = listDir(dir)
    const yamls = entries.filter(f => f.endsWith('.yaml'))
    const ids = new Set(yamls.map(f => f.slice(0, -5)))
    const used = new Set(yamls)
    const kids = []

    for (const f of yamls) {
      const id = f.slice(0, -5)
      const path = join(dir, f)
      const file = ctx.rel(path)
      const raw = ctx.readYaml(path)

      if (!raw) {
        continue
      }

      if (raw.id !== undefined && raw.id !== id) {
        ctx.errors.push(`${file}: id "${raw.id}" must match the file name "${id}"`)
      }

      const n = ctx.node(raw, id, parent, file, '')

      if (!n) {
        continue
      }

      const fullId = parent ? `${parent}.${id}` : id
      // code sidecars: <id>.pseudo, <id>.snippet.<lang>. Only files count: a folder with such a name
      // is reported below as a folder with no matching yaml.
      const pseudoF = `${id}.pseudo`
      const hasPseudo = entries.includes(pseudoF) && isFile(join(dir, pseudoF))
      const snippets = entries.filter(e => {
        const m = e.match(SNIPPET_RE)

        return m && m[1] === id && isFile(join(dir, e))
      })

      if (hasPseudo || snippets.length) {
        if (raw.code !== undefined) {
          ctx.errors.push(`${file}: has inline "code" and sidecar files; keep code in the sidecars only`)
        }

        const code = {}

        if (hasPseudo) {
          code.pseudo = readText(join(dir, pseudoF))
          used.add(pseudoF)
        }

        if (snippets.length > 1) {
          ctx.errors.push(`${file}: more than one snippet sidecar (${snippets.join(', ')}); keep one`)
        }

        if (snippets.length) {
          const s = snippets[0]

          code.snippet = {
            lang: s.match(SNIPPET_RE)[2],
            source: readText(join(dir, s)),
          }

          for (const x of snippets) {
            used.add(x)
          }
        }

        n.out.code = code
      }

      // folder children
      const sub = join(dir, id)
      let fileKids = []

      if (isDir(sub)) {
        fileKids = readFolder(sub, fullId)
        used.add(id)
      }

      kids.push(normalized(n, file, 'order', ctx.errors, fileKids))
    }

    for (const e of entries) {
      if (used.has(e)) {
        continue
      }

      const p = join(dir, e)

      if (isDir(p)) {
        ctx.errors.push(
          `${ctx.rel(p)}/: folder has no matching ${e}.yaml next to it (a folder holds the children of the node with the same name)`,
        )
      } else {
        const m = e.match(SNIPPET_RE) || e.match(/^(.+)\.pseudo$/)

        ctx.errors.push(
          m && !ids.has(m[1])
            ? `${ctx.rel(p)}: code sidecar with no ${m[1]}.yaml next to it`
            : `${ctx.rel(p)}: unexpected file (node folders hold only <id>.yaml, <id>.pseudo, <id>.snippet.<lang> and <id>/ folders)`,
        )
      }
    }

    return kids
  }

  const nodesDir = join(root, 'nodes')

  if (!existsSync(nodesDir)) {
    ctx.errors.push('nodes/: missing (each top-level node is nodes/<id>.yaml)')
  }

  const tops = applyOrder(readFolder(nodesDir, null), app.order, 'app.yaml', 'order', ctx.errors, 'top-level node')

  const jDir = join(root, 'journeys')
  let journeys = []

  for (const f of listDir(jDir)) {
    const path = join(jDir, f)
    const file = ctx.rel(path)

    if (!f.endsWith('.yaml') || isDir(path)) {
      ctx.errors.push(`${file}: unexpected file (journeys/ holds only <id>.yaml)`)
      continue
    }

    const raw = ctx.readYaml(path)

    if (!raw) {
      continue
    }

    const id = f.slice(0, -5)

    ctx.loc.journeys.set(id, file)
    journeys.push(journey(raw, id, file, '', ctx))
  }

  journeys = applyOrder(journeys, app.journeyOrder, 'app.yaml', 'journeyOrder', ctx.errors, 'journey')

  const design = {
    title: app.title,
    summary: app.summary,
    ...(app.order !== undefined && { ordered: true }),
    nodes: tops,
    relations: ctx.relations,
    journeys,
  }

  return {
    design,
    loc: ctx.loc,
    errors: ctx.errors,
  }
}
