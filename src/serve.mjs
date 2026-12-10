// Live preview: builds the design, serves it on localhost, rebuilds on every change and
// tells open pages to reload (server-sent events). Errors show as a page listing the problems.
import { createServer } from 'node:http'
import { watch, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, sep } from 'node:path'
import { check, renderHtml, errorHtml } from './build.mjs'

export function serve(input, { port = 4173, host = '127.0.0.1', out, log = console.log } = {}) {
  let page = ''
  const clients = new Set()

  const rebuild = () => {
    // Runs from a timer: an exception here (a half-typed edit, a file gone mid-save) must not end the server.
    try {
      const r = check(input)

      if (r.errors.length) {
        page = errorHtml(r.errors, r.warnings, { live: true })
        log(`✗ ${r.errors.length} problem(s); the page lists them`)
      } else {
        page = renderHtml(r.design, { live: true })

        if (out) {
          mkdirSync(dirname(out), { recursive: true })
          writeFileSync(out, renderHtml(r.design))
        }

        log(
          `✓ ${r.stats.nodes} nodes, ${r.stats.relations} relations, ${r.stats.journeys} journeys${r.warnings.length ? `, ${r.warnings.length} warning(s)` : ''}`,
        )
      }
    } catch (e) {
      page = errorHtml([`build failed: ${e?.message ?? e}`], [], { live: true })
      log(`✗ build failed: ${e?.message ?? e}`)
    }

    for (const res of clients) {
      res.write('event: reload\ndata: 1\n\n')
    }
  }

  rebuild()

  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x')

    if (url.pathname === '/__events') {
      res.writeHead(200, {
        'content-type': 'text/event-stream',
        'cache-control': 'no-store',
        connection: 'keep-alive',
      })
      res.write(': connected\n\n')
      clients.add(res)
      req.on('close', () => clients.delete(res))

      return
    }

    if (url.pathname === '/' || url.pathname === '/index.html') {
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
      })

      return res.end(page)
    }

    res.writeHead(404).end('not found')
  })

  // Watch the design folder; ignore build output and dotfiles.
  let timer = null

  const watcher = watch(input, { recursive: true }, (_e, name) => {
    const rel = name ? String(name) : '' // relative to the watched folder
    const hidden = rel.split(sep).some(p => p.startsWith('.') && p.length > 1)
    const built = rel === 'dist' || rel.startsWith('dist' + sep)

    if (hidden || built) {
      return
    }

    clearTimeout(timer)
    timer = setTimeout(rebuild, 120)
  })

  const ready = new Promise((resolveReady, rejectReady) => {
    let tries = 0
    const listen = p => server.listen(p, host)

    server.on('error', e => {
      if (e.code === 'EADDRINUSE' && port !== 0 && tries++ < 20) {
        listen(port + tries)
      } else {
        rejectReady(e)
      }
    })
    server.on('listening', () => resolveReady(`http://${host}:${server.address().port}/`))
    listen(port)
  })

  const close = () => {
    watcher.close()
    clearTimeout(timer)

    for (const c of clients) {
      c.end()
    }

    server.close()
  }

  return {
    ready,
    close,
  }
}
