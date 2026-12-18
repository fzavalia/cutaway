// Diagrammer CLI: init | check | build | serve | tree | show
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve, dirname, relative } from 'node:path'
import { check, renderHtml } from './build.mjs'
import { load } from './load.mjs'
import { writeSharded } from './split.mjs'
import { serve } from './serve.mjs'

const DEFAULT_DIR = 'docs/design'
const HELP = `Usage: design.mjs <command> [design-dir] [options]

  init  [dir] --title "My app"     create a design folder that passes validation
  check [dir]                      validate; prints errors and warnings, exit 1 on errors
  build [dir] [-o out.html]        validate, then write dir/dist/index.html (self-contained)
  serve [dir] [--port 4173]        live preview: rebuilds and reloads the page on every change
  tree  [dir] [--under id] [--depth n]   outline of the node tree with each node's file
  show  <id> [dir]                 one node (or journey): file, summary, relations, journeys

[dir] defaults to docs/design.`

const DESIGN_README = `# Design preview

This design was generated with Diagrammer.

If the Diagrammer skill is not available, install it from your project root with Node.js 22.20.0 or later.

\`\`\`sh
npx skills add fzavalia/diagrammer
\`\`\`

To show the live preview, load the Diagrammer skill and run this command from the folder containing this README. Replace \`<skill-dir>\` with the absolute path to the installed skill directory.

\`\`\`sh
node "<skill-dir>/bin/design.mjs" serve .
\`\`\`

Open the URL printed by Diagrammer in a browser.
`

const argv = process.argv.slice(2)
const cmd = argv.shift()
const flags = {}
const pos = []

for (let i = 0; i < argv.length; i++) {
  const a = argv[i]

  if (a === '-o') {
    flags.out = argv[++i]
  } else if (a.startsWith('--')) {
    const [k, v] = a.slice(2).split('=')

    flags[k] = v ?? (argv[i + 1] && !argv[i + 1].startsWith('-') ? argv[++i] : true)
  } else {
    pos.push(a)
  }
}

const fail = msg => {
  console.error(msg)
  process.exit(1)
}

const findDir = given => {
  if (given) {
    return given
  }

  if (existsSync(join(DEFAULT_DIR, 'app.yaml'))) {
    return DEFAULT_DIR
  }

  fail(`No design folder at ${DEFAULT_DIR} (no app.yaml). Pass the folder, or run "init".`)
}

const shown = p => relative(process.cwd(), p) || '.'
const defaultOut = input => join(input, 'dist', 'index.html')

const report = (r, input) => {
  for (const w of r.warnings) {
    console.error(`warning: ${w}`)
  }

  if (r.errors.length) {
    fail(`✗ ${r.errors.length} problem(s) in ${shown(resolve(input))}:\n  - ${r.errors.join('\n  - ')}`)
  }
}

const loaded = input => {
  const r = check(input)

  report(r, input)

  return r
}

const cmds = {
  init() {
    const dir = pos[0] ?? DEFAULT_DIR
    const title = typeof flags.title === 'string' ? flags.title : 'My app'

    if (!title.trim()) {
      fail('--title must be non-empty')
    }

    if (existsSync(join(dir, 'app.yaml'))) {
      fail(`${dir}/app.yaml already exists`)
    }

    if (existsSync(dir) && readdirSync(dir).length) {
      fail(`${dir} is not empty`)
    }

    const files = writeSharded(
      {
        title,
        summary: typeof flags.summary === 'string' ? flags.summary : 'One line about what the app does',
        journeys: [],
        nodes: [
          {
            id: 'user',
            kind: 'actor',
            title: 'User',
            summary: 'The person using the app',
          },
          {
            id: 'app',
            kind: 'system',
            title,
            summary: 'The app we are designing',
          },
        ],
        relations: [
          {
            from: 'user',
            to: 'app',
            kind: 'interacts',
            label: 'uses',
          },
        ],
      },
      dir,
    )

    mkdirSync(join(dir, 'journeys'), { recursive: true })
    writeFileSync(join(dir, 'README.md'), DESIGN_README)
    files.push('README.md')

    const r = check(dir)

    report(r, dir)
    console.log(`✓ created ${dir}/ (${files.filter(f => !f.startsWith('.')).join(', ')})`)
  },

  check() {
    const input = findDir(pos[0])
    const r = loaded(input)

    console.log(
      `✓ ${r.stats.nodes} nodes, ${r.stats.relations} relations, ${r.stats.journeys} journeys${r.warnings.length ? `, ${r.warnings.length} warning(s)` : ''}`,
    )
  },

  build() {
    const input = findDir(pos[0])
    const r = loaded(input)
    const out = resolve(flags.out ?? defaultOut(input))

    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, renderHtml(r.design))
    console.log(
      `✓ ${r.stats.nodes} nodes, ${r.stats.relations} relations, ${r.stats.journeys} journeys → ${shown(out)}`,
    )
  },

  async serve() {
    const input = findDir(pos[0])

    const s = serve(input, {
      port: flags.port !== undefined ? +flags.port : 4173,
      out: resolve(defaultOut(input)),
    })

    console.log(`Live preview: ${await s.ready}  (watching ${shown(resolve(input))}; Ctrl+C to stop)`)
  },

  tree() {
    const input = findDir(pos[0])
    const l = load(input)

    if (!l.design) {
      fail(l.errors.join('\n'))
    }

    const depth = flags.depth !== undefined ? +flags.depth : Infinity
    const under = typeof flags.under === 'string' ? flags.under : null
    const d = l.design
    const lines = []

    const walk = (list, parent, lvl) => {
      for (const n of list) {
        const id = parent ? `${parent}.${n.id}` : n.id
        const inScope = !under || id === under || id.startsWith(under + '.')
        const onPath = under && under.startsWith(id + '.')
        const rel = under ? (inScope ? lvl - under.split('.').length + 1 : -1) : lvl

        if (inScope && rel < depth) {
          const kids = n.children?.length ? `  ${n.children.length} inside` : n.code ? '  code' : ''

          lines.push(
            `${'  '.repeat(Math.max(rel, 0))}${id}  [${n.kind}] ${n.title}${kids}  — ${l.loc.nodes.get(id)}`,
          )
        }

        if (inScope || onPath) {
          walk(n.children ?? [], id, lvl + 1)
        }
      }
    }

    if (!under) {
      console.log(`${d.title} — ${d.summary ?? ''}`)
    }

    walk(d.nodes, null, 0)

    if (under && !lines.length) {
      fail(`no node ${under}`)
    }

    console.log(lines.join('\n'))

    if (!under) {
      console.log(`\njourneys:`)

      for (const j of d.journeys) {
        console.log(`  ${j.id}  ${j.title} (${j.steps.length} steps)  — ${l.loc.journeys.get(j.id)}`)
      }

      if (!d.journeys.length) {
        console.log('  (none)')
      }
    }

    if (l.errors.length) {
      console.error(`\n(${l.errors.length} load problem(s); run "check")`)
    }
  },

  show() {
    const id = pos[0]

    if (!id) {
      fail('usage: show <id> [dir]')
    }

    const input = findDir(pos[1])
    const l = load(input)

    if (!l.design) {
      fail(l.errors.join('\n'))
    }

    const d = l.design
    const all = new Map()

    const walk = (list, parent) => {
      for (const n of list) {
        const f = parent ? `${parent}.${n.id}` : n.id

        all.set(f, {
          n,
          parent,
        })
        walk(n.children ?? [], f)
      }
    }

    walk(d.nodes, null)

    const j = d.journeys.find(x => x.id === id || `journey.${x.id}` === id)

    if (!all.has(id) && j) {
      console.log(`journey ${j.id}: ${j.title}  — ${l.loc.journeys.get(j.id)}${j.actor ? `\nactor: ${j.actor}` : ''}`)

      for (const [i, s] of j.steps.entries()) {
        const sender = s.back ? s.to : s.from
        const receiver = s.back ? s.from : s.to

        console.log(`  ${i + 1}. ${sender} → ${receiver}  ${s.label ?? ''}${s.back ? '  (back)' : ''}`)
      }

      return
    }

    if (!all.has(id)) {
      const near = [...all.keys()].filter(k => k.toLowerCase().includes(id.toLowerCase().split('.').pop())).slice(0, 8)

      fail(`no node or journey "${id}"${near.length ? `. Did you mean: ${near.join(', ')}` : ''}`)
    }

    const { n, parent } = all.get(id)
    const file = l.loc.nodes.get(id)
    const pseudoFile = l.loc.pseudocode.get(id)
    const code = pseudoFile ?? (typeof n.code?.pseudo === 'string' ? 'inline' : null)

    console.log(`${id}  [${n.kind}] ${n.title}`)
    console.log(`file: ${file}${code ? `\ncode: ${code}` : ''}`)
    console.log(`summary: ${n.summary ?? ''}${n.tech ? `\ntech: ${n.tech}` : ''}`)
    console.log(
      `parent: ${parent ?? '(overview)'}${n.children?.length ? `\nchildren: ${n.children.map(c => c.id).join(', ')}` : ''}`,
    )

    const inside = x => x === id || x.startsWith(id + '.')
    const out = d.relations.filter(r => inside(r.from) && !inside(r.to))
    const inn = d.relations.filter(r => inside(r.to) && !inside(r.from))
    const fmt = (r, other) => `  ${r.kind} ${other}${r.label ? `  "${r.label}"` : ''}`

    if (out.length) {
      console.log(`out:\n${out.map(r => fmt(r, (r.from !== id ? r.from + ' → ' : '→ ') + r.to)).join('\n')}`)
    }

    if (inn.length) {
      console.log(`in:\n${inn.map(r => fmt(r, '← ' + r.from + (r.to !== id ? ` (into ${r.to})` : ''))).join('\n')}`)
    }

    const js = []

    for (const jj of d.journeys) {
      for (const [i, s] of jj.steps.entries()) {
        if (inside(s.from) || inside(s.to)) {
          js.push(`  ${jj.id} step ${i + 1}: ${s.label ?? ''}`)
        }
      }
    }

    if (js.length) {
      console.log(`journeys:\n${js.join('\n')}`)
    }
  },
}

if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
  console.log(HELP)
} else if (!cmds[cmd]) {
  fail(`unknown command "${cmd}"\n\n${HELP}`)
} else {
  await cmds[cmd]()
}
