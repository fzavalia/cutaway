// Inlines viewer assets and a validated design into one self-contained HTML file.
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { load } from './load.mjs'
import { validate } from './validate.mjs'

const here = dirname(fileURLToPath(import.meta.url))

// Bundled: the viewer files sit next to design.mjs. From source: ../skills/diagrammer/bin.
const VIEWER = [join(here, 'viewer.html'), join(here, '../skills/diagrammer/bin/viewer.html')].find(p => existsSync(p))

const STYLE_FILES = ['tokens.css', 'viewer.css']
const SCRIPT_TAG = '<script src="viewer.js"></script>'
const DESIGN_MARKER = '/*__DESIGN__*/ null'
const LIVE_MARKER = '/*__LIVE__*/'
const LIVE_SCRIPT = "new EventSource('/__events').addEventListener('reload', () => location.reload());"

// load + validate in one step: { design, errors, warnings, stats, loc }
export function check(input) {
  const l = load(input)

  if (!l.design) {
    return {
      ...l,
      warnings: [],
      stats: null,
    }
  }

  const v = validate(l.design, l.loc)

  return {
    ...l,
    errors: [...l.errors, ...v.errors],
    warnings: v.warnings,
    stats: v.stats,
  }
}

export function renderHtml(design, { live = false } = {}) {
  if (!VIEWER) {
    throw new Error('viewer.html not found next to the CLI')
  }

  const dir = dirname(VIEWER)
  let template = readFileSync(VIEWER, 'utf8')

  for (const file of STYLE_FILES) {
    const tag = `<link rel="stylesheet" href="${file}" />`

    if (!template.includes(tag)) {
      throw new Error(`viewer.html is missing ${tag}`)
    }

    const css = readFileSync(join(dir, file), 'utf8')

    template = template.replace(tag, () => `<style>\n${css}    </style>`)
  }

  if (!template.includes(SCRIPT_TAG)) {
    throw new Error(`viewer.html is missing ${SCRIPT_TAG}`)
  }

  const js = readFileSync(join(dir, 'viewer.js'), 'utf8')

  for (const marker of [DESIGN_MARKER, LIVE_MARKER]) {
    if (!js.includes(marker)) {
      throw new Error(`viewer.js is missing ${marker}`)
    }
  }

  // Escape "</" so embedded data cannot close the <script> tag.
  const json = JSON.stringify(design).replace(/<\//g, '<\\/')
  const script = js.replace(LIVE_MARKER, () => (live ? LIVE_SCRIPT : '')).replace(DESIGN_MARKER, () => json)

  return template.replace(SCRIPT_TAG, () => `<script>\n${script}    </script>`)
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

export function errorHtml(errors, warnings, { live = false } = {}) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Design has problems</title><style>
body{margin:0;background:#efe9e5;color:#1d1b1b;font:15px/1.5 system-ui,sans-serif;padding:32px max(4vw,16px)}
h1{font-size:28px;font-weight:800;letter-spacing:-0.02em;margin:0 0 6px}p{color:#5f5856;margin:0 0 20px}
li{font:14px/1.5 ui-monospace,monospace;margin:6px 0;white-space:pre-wrap;overflow-wrap:anywhere}
.e li::marker{color:#d92d20}.w{color:#9a6700}</style></head><body>
<h1>${errors.length} problem${errors.length === 1 ? '' : 's'} in the design</h1>
<p>Fix these and the page reloads by itself.</p>
<ul class="e">${errors.map(e => `<li>${esc(e)}</li>`).join('')}</ul>
${warnings.length ? `<h2 class="w">Warnings</h2><ul>${warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
${live ? `<script>${LIVE_SCRIPT}</script>` : ''}</body></html>`
}
