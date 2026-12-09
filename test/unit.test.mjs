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
const tmp = () => mkdtempSync(join(tmpdir(), 'fz-app-designer-'))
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
        { id: 'user', kind: 'actor', title: 'User', summary: 'Buys' },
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
              code: { pseudo: 'insert order\n', snippet: { lang: 'ts', source: 'export {}\n' } },
            },
            {
              id: 'db',
              kind: 'store',
              title: 'Postgres',
              summary: 'Data',
              children: [{ id: 'orders', kind: 'table', title: 'orders', summary: 'Orders' }],
            },
          ],
        },
      ],
      relations: [
        { from: 'user', to: 'api.createOrder', kind: 'calls', label: 'checkout' },
        { from: 'api.createOrder', to: 'api.db.orders', kind: 'writes', label: 'INSERT' },
      ],
      journeys: [
        {
          id: 'checkout',
          title: 'Checkout',
          actor: 'user',
          steps: [{ from: 'user', to: 'api.createOrder', label: 'Pays' }],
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

test('inline code plus a sidecar', () => {
  const dir = fixture()
  edit(dir, 'nodes/api/createOrder.yaml', s => s + 'code:\n  pseudo: x\n')
  has(errorsOf(dir), 'nodes/api/createOrder.yaml', 'inline "code" and sidecar')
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

test('unknown key, stray file, folder without yaml, sidecar without yaml', () => {
  const dir = fixture()
  edit(dir, 'nodes/user.yaml', s => s.replace('summary:', 'sumary:'))
  writeFileSync(join(dir, 'nodes/api/notes.md'), 'hi')
  mkdirSync(join(dir, 'nodes/ghost'))
  writeFileSync(join(dir, 'nodes/api/gone.pseudo'), 'x')
  const errs = errorsOf(dir)
  has(errs, 'nodes/user.yaml', 'unknown key "sumary"')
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
  for (let i = 0; i < 13; i++)
    writeFileSync(join(dir, `nodes/api/db/t${i}.yaml`), `kind: table\ntitle: t${i}\nsummary: x\n`)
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

test('single file: relations, journeys or nodes that are not lists are errors, not crashes', () => {
  const dir = tmp(),
    f = join(dir, 'design.yaml')
  for (const [key, val] of [
    ['relations', '{}'],
    ['relations', 'foo'],
    ['journeys', '{}'],
    ['nodes', 'x'],
  ]) {
    const nodes = key === 'nodes' ? '' : 'nodes: [ { id: a, kind: actor, title: A, summary: A } ]\n'
    writeFileSync(f, `title: T\nsummary: S\n${nodes}${key}: ${val}\n`)
    has(load(f).errors, 'design.yaml', `${key} must be a list`)
  }
  writeFileSync(f, '- just\n- a list\n')
  has(load(f).errors, 'design.yaml', 'must be a mapping')
})

test('a folder named like a code sidecar is reported, not read', () => {
  const dir = fixture()
  mkdirSync(join(dir, 'nodes/user.pseudo'))
  mkdirSync(join(dir, 'nodes/api/createOrder.snippet.go'))
  const errors = errorsOf(dir)
  has(errors, 'nodes/user.pseudo/', 'folder has no matching user.pseudo.yaml')
  has(errors, 'nodes/api/createOrder.snippet.go/', 'folder has no matching')
  assert.equal(errors.length, 2, errors.join('\n'))
})

// ── split ──────────────────────────────────────────────────────────────────
const cli = (...a) => spawnSync(process.execPath, [join(repo, 'src/cli.mjs'), ...a], { encoding: 'utf8' })
const singleWith = node => {
  const dir = tmp(),
    f = join(dir, 'design.yaml')
  writeFileSync(
    f,
    `title: T\nsummary: S\nnodes:\n  - { id: user, kind: actor, title: U, summary: U }\n  - ${node}\nrelations: [ { from: user, to: b, kind: calls } ]\n`,
  )
  return { dir, f }
}

test('split refuses ids that would escape the folder', () => {
  const { dir, f } = singleWith('{ id: "../../evil", kind: system, title: E, summary: E }')
  const r = cli('split', f, join(dir, 'out'))
  assert.equal(r.status, 1)
  assert.match(r.stderr + r.stdout, /must be camelCase/)
  assert.throws(() => writeSharded({ title: 'T', nodes: [{ id: '../../evil' }] }, join(dir, 'out2')), /outside/)
})

test('split refuses a snippet lang that is not a valid sidecar extension', () => {
  const { dir, f } = singleWith(
    '{ id: b, kind: system, title: B, summary: B, code: { snippet: { lang: "c#", source: "x" } } }',
  )
  const r = cli('split', f, join(dir, 'out'))
  assert.equal(r.status, 1)
  assert.match(r.stderr + r.stdout, /lang "c#" may only use/)
})

test('split refuses relations from unknown nodes instead of dropping them', () => {
  const { dir, f } = singleWith('{ id: b, kind: system, title: B, summary: B }')
  edit(dir, 'design.yaml', s => s.replace('from: user', 'from: ghost'))
  const r = cli('split', f, join(dir, 'out'))
  assert.equal(r.status, 1)
  assert.match(r.stderr + r.stdout, /unknown "from" ghost/)
})

// ── live server ────────────────────────────────────────────────────────────
test('serve: page has the live hook, edits push a reload, errors show as a page', async () => {
  const dir = fixture()
  const s = serve(dir, { port: 0, log: () => {} })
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
        if (buf.includes(want)) return true
      }
      return false
    }
    // The watcher can deliver a late event from writing the fixture, so a reload event alone doesn't
    // mean this edit is built yet: poll the page until it shows the change.
    const pageWith = async text => {
      let page = ''
      for (const until = Date.now() + 5000; Date.now() < until; await new Promise(r => setTimeout(r, 50))) {
        if ((page = await (await fetch(url)).text()).includes(text)) break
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
  const s = serve(dir, { port: 0, log: () => {}, out: join(dir, 'app.yaml', 'index.html') })
  try {
    const page = await (await fetch(await s.ready)).text()
    assert.ok(page.includes('build failed'), page.slice(page.indexOf('<h1>'), page.indexOf('<h1>') + 300))
  } finally {
    s.close()
  }
})

// ── bundled CLI ────────────────────────────────────────────────────────────
test('skill/bin/design.mjs is up to date with src/', async () => {
  const out = join(tmp(), 'design.mjs')
  await bundle(out)
  assert.equal(
    readFileSync(join(repo, 'skill/bin/design.mjs'), 'utf8'),
    readFileSync(out, 'utf8'),
    'run npm run bundle',
  )
})

test('bundled CLI works from a copy with no node_modules', () => {
  const skill = join(tmp(), 'skill')
  cpSync(join(repo, 'skill'), skill, { recursive: true })
  const work = tmp()
  const run = (...a) =>
    execFileSync(process.execPath, [join(skill, 'bin/design.mjs'), ...a], { cwd: work, encoding: 'utf8' })
  assert.match(run('init', '--title', 'Todo app'), /created design/)
  assert.match(run('check'), /2 nodes, 1 relations, 0 journeys/)
  assert.match(run('build'), /design\/dist\/index\.html/)
  assert.ok(readFileSync(join(work, 'design/dist/index.html'), 'utf8').includes('"title":"Todo app"'))
  assert.match(run('tree'), /app {2}\[system, planned\] Todo app {2}— nodes\/app\.yaml/)
  assert.match(run('show', 'app'), /in:\n {2}interacts ← user/)
  const bad = spawnSync(process.execPath, [join(skill, 'bin/design.mjs'), 'show', 'nope'], {
    cwd: work,
    encoding: 'utf8',
  })
  assert.equal(bad.status, 1)
})
