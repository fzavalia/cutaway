// node --test test/unit.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync, spawnSync } from 'node:child_process'
import { bundle } from '../scripts/bundle.mjs'
import { load } from '../src/load.mjs'
import { check } from '../src/build.mjs'
import { writeSharded } from '../src/split.mjs'
import { serve } from '../src/serve.mjs'

const repo = join(dirname(fileURLToPath(import.meta.url)), '..')
const tmp = () => mkdtempSync(join(tmpdir(), 'diagrammer-'))

const sortRels = d => ({
  ...d,
  relations: [...d.relations].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
})

// ── negative cases on a small fixture ──────────────────────────────────────
const fixture = () => {
  const dir = tmp()

  writeSharded(
    {
      title: 'Shop',
      summary: 'Sells things',
      nodes: [
        {
          id: 'user',
          kind: 'actor',
          title: 'User',
          summary: 'Buys',
        },
        {
          id: 'api',
          kind: 'system',
          title: 'API',
          summary: 'Backend',
          children: [
            {
              id: 'createOrder',
              kind: 'endpoint',
              title: 'POST /orders',
              summary: 'Creates an order',
              code: {
                pseudo: 'insert order\n',
              },
            },
            {
              id: 'db',
              kind: 'store',
              title: 'Postgres',
              summary: 'Data',
              children: [
                {
                  id: 'orders',
                  kind: 'table',
                  title: 'orders',
                  summary: 'Orders',
                },
              ],
            },
          ],
        },
      ],
      relations: [
        {
          from: 'user',
          to: 'api.createOrder',
          kind: 'calls',
          label: 'checkout',
        },
        {
          from: 'api.createOrder',
          to: 'api.db.orders',
          kind: 'writes',
          label: 'INSERT',
        },
      ],
      journeys: [
        {
          id: 'checkout',
          title: 'Checkout',
          actor: 'user',
          steps: [
            {
              from: 'user',
              to: 'api.createOrder',
              label: 'Pays',
            },
          ],
        },
      ],
    },
    dir,
  )

  return dir
}

const errorsOf = dir => check(dir).errors

const has = (errors, file, text) =>
  assert.ok(
    errors.some(e => e.startsWith(file + ':') && e.includes(text)),
    `expected "${file}: …${text}…" in:\n${errors.join('\n')}`,
  )

const edit = (dir, rel, fn) => writeFileSync(join(dir, rel), fn(readFileSync(join(dir, rel), 'utf8')))

test('fixture is valid', () => assert.deepEqual(errorsOf(fixture()), []))

test('node titles and summaries must be text', () => {
  const dir = fixture()
  const file = 'nodes/user.yaml'

  edit(dir, file, s => s.replace('title: User', 'title: 42').replace('summary: Buys', 'summary: 123'))

  const errors = errorsOf(dir)

  has(errors, file, 'user: title must be text')
  has(errors, file, 'user: summary must be text')
})

test('journey step with no matching relation names the journey file', () => {
  const dir = fixture()

  edit(dir, 'journeys/checkout.yaml', s => s + '  - { from: api.createOrder, to: user, label: oops }\n')
  has(errorsOf(dir), 'journeys/checkout.yaml', 'no matching relation declared')
})

test('id defined inline and as a file', () => {
  const dir = fixture()

  edit(dir, 'nodes/api/db.yaml', s => s + 'children:\n  - { id: orders, kind: table, title: orders, summary: again }\n')
  has(errorsOf(dir), 'nodes/api/db/orders.yaml', 'api.db.orders is already defined in nodes/api/db.yaml')
})

test('inline children load as nodes: nested, ordered, and reachable by relations', () => {
  const dir = fixture()

  rmSync(join(dir, 'nodes/api/db'), { recursive: true })
  edit(
    dir,
    'nodes/api/db.yaml',
    s =>
      s +
      'order: [ orders, carts ]\n' +
      'children:\n' +
      '  - { id: carts, kind: table, title: carts, summary: Open carts }\n' +
      '  - id: orders\n' +
      '    kind: table\n' +
      '    title: orders\n' +
      '    summary: Orders\n' +
      '    children:\n' +
      '      - { id: lines, kind: table, title: lines, summary: Order lines }\n',
  )
  edit(
    dir,
    'nodes/api/createOrder.yaml',
    s => s + '  - { to: api.db.carts, kind: reads }\n  - { to: api.db.orders.lines, kind: writes }\n',
  )

  assert.deepEqual(errorsOf(dir), [])

  const db = load(dir)
    .design.nodes.find(n => n.id === 'api')
    .children.find(n => n.id === 'db')

  assert.equal(db.ordered, true)
  assert.deepEqual(
    db.children.map(c => c.id),
    ['orders', 'carts'],
  )
  assert.deepEqual(
    db.children[0].children.map(c => [c.id, c.kind]),
    [['lines', 'table']],
  )
})

test("an inline child's order is checked and named by its position", () => {
  const dir = fixture()

  edit(
    dir,
    'nodes/api/db/orders.yaml',
    s =>
      s +
      'children:\n' +
      '  - id: lines\n' +
      '    kind: table\n' +
      '    title: lines\n' +
      '    summary: Order lines\n' +
      '    order: [ tax ]\n' +
      '    children:\n' +
      '      - { id: taxes, kind: table, title: taxes, summary: Tax rows }\n',
  )
  has(
    errorsOf(dir),
    'nodes/api/db/orders.yaml',
    'children[0] (lines) order lists "tax", which is not a child (have: taxes)',
  )
})

test('inline code plus a sidecar', () => {
  const dir = fixture()

  edit(dir, 'nodes/api/createOrder.yaml', s => s + 'code:\n  pseudo: x\n')
  has(errorsOf(dir), 'nodes/api/createOrder.yaml', 'inline "code" and a pseudocode sidecar')
})

test('relation to an unknown node names the from-file', () => {
  const dir = fixture()

  edit(dir, 'nodes/api/createOrder.yaml', s => s.replace('to: api.db.orders', 'to: api.db.order'))
  has(errorsOf(dir), 'nodes/api/createOrder.yaml', 'unknown "to" api.db.order')
})

test('orphan node', () => {
  const dir = fixture()

  writeFileSync(join(dir, 'nodes/api/db/audit.yaml'), 'kind: table\ntitle: audit\nsummary: Log\n')
  has(errorsOf(dir), 'nodes/api/db/audit.yaml', 'orphan: api.db.audit')
})

test('order entry that is not a child', () => {
  const dir = fixture()

  edit(dir, 'nodes/api.yaml', s => s + 'order: [ db, createOrders ]\n')
  has(errorsOf(dir), 'nodes/api.yaml', 'order lists "createOrders"')
})

test('order pins the layout: ordered flag on the node and the design', () => {
  const dir = fixture()

  assert.equal(load(dir).design.nodes.find(n => n.id === 'api').ordered, undefined)
  edit(dir, 'nodes/api.yaml', s => s + 'order: [ db, createOrder ]\n')

  const d = load(dir).design

  assert.equal(d.ordered, true) // the fixture's app.yaml lists [user, api]
  assert.equal(d.nodes.find(n => n.id === 'api').ordered, true)

  // a pinned order survives a round trip even when it is alphabetical
  const out = join(tmp(), 'design')

  writeSharded(d, out)

  assert.equal(load(out).design.ordered, true)
})

test('unknown key, stray file, folder without yaml, sidecar without yaml', () => {
  const dir = fixture()

  edit(dir, 'nodes/user.yaml', s => s.replace('summary:', 'sumary:'))
  edit(dir, 'nodes/api.yaml', s => s + '\nstatus: planned\n')
  writeFileSync(join(dir, 'nodes/api/notes.md'), 'hi')
  mkdirSync(join(dir, 'nodes/ghost'))
  writeFileSync(join(dir, 'nodes/api/gone.pseudo'), 'x')

  const errs = errorsOf(dir)

  has(errs, 'nodes/user.yaml', 'unknown key "sumary"')
  has(errs, 'nodes/api.yaml', 'unknown key "status"')
  has(errs, 'nodes/api/notes.md', 'unexpected file')
  has(errs, 'nodes/ghost/', 'no matching ghost.yaml')
  has(errs, 'nodes/api/gone.pseudo', 'sidecar with no gone.yaml')
})

test('leaf endpoint without pseudocode', () => {
  const dir = fixture()

  rmSync(join(dir, 'nodes/api/createOrder.pseudo'))
  has(errorsOf(dir), 'nodes/api/createOrder.yaml', 'needs pseudocode')
})

test('warnings: crowded level and long journey', () => {
  const dir = fixture()

  for (let i = 0; i < 13; i++) {
    writeFileSync(join(dir, `nodes/api/db/t${i}.yaml`), `kind: table\ntitle: t${i}\nsummary: x\n`)
  }

  edit(
    dir,
    'nodes/api/createOrder.yaml',
    s => s + Array.from({ length: 13 }, (_, i) => `  - { to: api.db.t${i}, kind: writes }\n`).join(''),
  )
  edit(dir, 'journeys/checkout.yaml', s => s + '  - { from: user, to: api.createOrder, label: again }\n'.repeat(9))

  const r = check(dir)

  assert.deepEqual(r.errors, [])
  assert.ok(
    r.warnings.some(w => w.startsWith('nodes/api/db.yaml:') && w.includes('14 children')),
    r.warnings.join('\n'),
  )
  assert.ok(
    r.warnings.some(w => w.startsWith('journeys/checkout.yaml:') && w.includes('10 steps')),
    r.warnings.join('\n'),
  )
})

test('YAML syntax error names the file', () => {
  const dir = fixture()

  edit(dir, 'nodes/user.yaml', s => s + 'relations: [ { to: api\n')
  has(errorsOf(dir), 'nodes/user.yaml', 'YAML error')
})

test('a folder named like a code sidecar is reported, not read', () => {
  const dir = fixture()

  mkdirSync(join(dir, 'nodes/user.pseudo'))

  const errors = errorsOf(dir)

  has(errors, 'nodes/user.pseudo/', 'folder has no matching user.pseudo.yaml')
  assert.equal(errors.length, 1, errors.join('\n'))
})

test('writeSharded refuses ids that would write outside its folder', () => {
  const design = {
    title: 'T',
    nodes: [{ id: '../../evil' }],
  }

  assert.throws(() => writeSharded(design, join(tmp(), 'out')), /outside/)
})

// ── live server ────────────────────────────────────────────────────────────
test('serve: page has the live hook, edits push a reload, errors show as a page', async () => {
  const dir = fixture()

  const s = serve(dir, {
    port: 0,
    log: () => {},
  })

  try {
    const url = await s.ready
    const html = await (await fetch(url)).text()

    assert.ok(html.includes("new EventSource('/__events')"))

    const ctl = new AbortController()
    const events = await fetch(url + '__events', { signal: ctl.signal })
    const reader = events.body.getReader()

    const next = async want => {
      let buf = ''
      const until = Date.now() + 5000

      while (Date.now() < until) {
        const { value } = await Promise.race([reader.read(), new Promise(r => setTimeout(() => r({}), 5000))])

        buf += value ? new TextDecoder().decode(value) : ''

        if (buf.includes(want)) {
          return true
        }
      }

      return false
    }

    // The watcher can deliver a late event from writing the fixture, so a reload event alone doesn't
    // mean this edit is built yet: poll the page until it shows the change.
    const pageWith = async text => {
      let page = ''
      const until = Date.now() + 5000

      while (Date.now() < until) {
        page = await (await fetch(url)).text()

        if (page.includes(text)) {
          break
        }

        await new Promise(r => setTimeout(r, 50))
      }

      return page
    }

    await next(': connected')
    await new Promise(r => setTimeout(r, 200)) // let the watcher settle

    edit(dir, 'nodes/user.yaml', s => s.replace('Buys', 'Buys things'))
    assert.ok(await next('event: reload'), 'reload event after an edit')
    assert.ok((await pageWith('Buys things')).includes('Buys things'))

    edit(dir, 'nodes/user.yaml', s => s.replace('kind: actor', 'kind: person'))
    assert.ok(await next('event: reload'), 'reload event after a broken edit')

    const err = await pageWith('unknown kind &quot;person&quot;')

    assert.ok(err.includes('problem') && err.includes('unknown kind &quot;person&quot;'), err.slice(0, 400))

    edit(dir, 'nodes/user.yaml', s => s.replace('kind: person', 'kind: actor'))
    assert.ok((await pageWith('Buys things')).includes('Buys things'), 'design page again after recovering')
    ctl.abort()
  } finally {
    s.close()
  }
})

test('serve: a rebuild that throws shows an error page instead of ending the server', async () => {
  const dir = fixture()
  // out under a file: mkdir throws inside rebuild() (ENOTDIR or EEXIST, depending on the OS)
  const s = serve(dir, {
    port: 0,
    log: () => {},
    out: join(dir, 'app.yaml', 'index.html'),
  })

  try {
    const page = await (await fetch(await s.ready)).text()

    assert.ok(page.includes('build failed'), page.slice(page.indexOf('<h1>'), page.indexOf('<h1>') + 300))
  } finally {
    s.close()
  }
})

// ── bundled CLI ────────────────────────────────────────────────────────────
test('init rejects a blank title before writing design files', () => {
  const dir = tmp()
  const cli = join(repo, 'skills/diagrammer/bin/design.mjs')
  const invalid = spawnSync(process.execPath, [cli, 'init', dir, '--title='], {
    encoding: 'utf8',
  })

  assert.equal(invalid.status, 1)
  assert.match(invalid.stderr, /--title must be non-empty/)
  assert.match(execFileSync(process.execPath, [cli, 'init', dir, '--title=Shop'], { encoding: 'utf8' }), /created/)
  assert.deepEqual(errorsOf(dir), [])
})

test('show points journey response arrows toward the original sender', () => {
  const cli = join(repo, 'skills/diagrammer/bin/design.mjs')
  const dir = join(repo, 'docs/design')
  const output = execFileSync(process.execPath, [cli, 'show', 'addTodo', dir], {
    encoding: 'utf8',
  })

  assert.match(output, /backend\.createTodo → database\.todos {2}Insert an incomplete todo/)
  assert.match(output, /database\.todos → backend\.createTodo {2}Return the stored todo {2}\(back\)/)
})

test('show distinguishes pseudocode sidecars from inline pseudocode', () => {
  const dir = fixture()
  const endpoint = 'nodes/api/createOrder'
  const show = id =>
    execFileSync(process.execPath, [join(repo, 'skills/diagrammer/bin/design.mjs'), 'show', id, dir], {
      encoding: 'utf8',
    })

  writeFileSync(join(dir, `${endpoint}.snippet.js`), 'export {}\n')
  edit(
    dir,
    `${endpoint}.yaml`,
    s =>
      s +
      'children:\n' +
      '  - id: validate\n' +
      '    kind: workflow\n' +
      '    title: Validate\n' +
      '    summary: Checks the order\n' +
      '    code: { pseudo: check order }\n' +
      '    relations: [{ to: api.db.orders, kind: reads }]\n',
  )

  has(errorsOf(dir), `${endpoint}.snippet.js`, 'unexpected file')
  assert.match(show('api.createOrder'), /^code: nodes\/api\/createOrder\.pseudo$/m)
  assert.match(show('api.createOrder.validate'), /^code: inline$/m)

  rmSync(join(dir, `${endpoint}.snippet.js`))
  assert.deepEqual(errorsOf(dir), [])

  edit(dir, `${endpoint}.yaml`, s => s.replace('pseudo: check order', 'pseudo: check order, snippet: {}'))
  has(errorsOf(dir), `${endpoint}.yaml`, 'code has unknown key "snippet"')
})

test('skills/diagrammer/bin/design.mjs is up to date with src/', async () => {
  const out = join(tmp(), 'design.mjs')

  await bundle(out)

  assert.equal(
    readFileSync(join(repo, 'skills/diagrammer/bin/design.mjs'), 'utf8'),
    readFileSync(out, 'utf8'),
    'run npm run bundle',
  )
})

test('bundled CLI works from a copy with no node_modules', () => {
  const skill = join(tmp(), 'skill')

  cpSync(join(repo, 'skills/diagrammer'), skill, { recursive: true })

  const work = tmp()

  const run = (...a) =>
    execFileSync(process.execPath, [join(skill, 'bin/design.mjs'), ...a], {
      cwd: work,
      encoding: 'utf8',
    })

  assert.match(run('init', '--title', 'Todo app'), /created docs\/design/)
  assert.match(run('check'), /2 nodes, 1 relations, 0 journeys/)
  assert.match(run('build'), /docs\/design\/dist\/index\.html/)

  const html = readFileSync(join(work, 'docs/design/dist/index.html'), 'utf8')
  const readme = readFileSync(join(work, 'docs/design/README.md'), 'utf8')

  assert.match(readme, /generated with Diagrammer/)
  assert.match(readme, /npx skills add fzavalia\/diagrammer/)
  assert.match(readme, /design\.mjs" serve \./)
  assert.match(html, /<style>\s*:root\s*\{/)
  assert.match(html, /<script>\s*\{\s*const D = \{[^\n]*"title":"Todo app"/)
  assert.doesNotMatch(html, /(?:href|src)="viewer\.(?:css|js)"|new EventSource/)
  assert.match(run('tree'), /app {2}\[system\] Todo app {2}— nodes\/app\.yaml/)
  assert.match(run('show', 'app'), /in:\n {2}interacts ← user/)

  const bad = spawnSync(process.execPath, [join(skill, 'bin/design.mjs'), 'show', 'nope'], {
    cwd: work,
    encoding: 'utf8',
  })

  assert.equal(bad.status, 1)

  const other = tmp()

  const runIn = (...a) =>
    spawnSync(process.execPath, [join(skill, 'bin/design.mjs'), ...a], {
      cwd: other,
      encoding: 'utf8',
    })

  assert.match(runIn('init', 'design').stdout, /created design/)

  const missing = runIn('check')

  assert.equal(missing.status, 1)
  assert.match(missing.stderr, /No design folder at docs\/design/)
  assert.match(runIn('check', 'design').stdout, /2 nodes/)
})
