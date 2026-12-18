{
  const D = /*__DESIGN__*/ null
  /*__LIVE__*/

  // ── icons (lucide paths) ──────────────────────────────────
  const ICONS = {
    back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    chev: '<path d="m9 18 6-6-6-6"/>',
    minus: '<path d="M5 12h14"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    moon: '<path d="M20.98 13.35A9 9 0 0 1 10.65 3.02 9 9 0 1 0 20.98 13.35Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
    fit: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
    next: '<path d="M6 4l12 8-12 8z"/>',
    prev: '<path d="M18 4 6 12l12 8z"/>',
    zoom: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="M11 8v6"/><path d="M8 11h6"/>',
    code: '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    layers:
      '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
    route:
      '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
  }

  const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`

  for (const el of document.querySelectorAll('[data-ic]')) {
    if (el.tagName === 'I') {
      el.outerHTML = ic(el.dataset.ic)
    } else {
      el.insertAdjacentHTML('afterbegin', ic(el.dataset.ic))
    }
  }

  // ── model ─────────────────────────────────────────────────
  const N = new Map()

  const walk = (list, parent) => {
    for (const n of list || []) {
      const id = parent ? parent + '.' + n.id : n.id
      const o = Object.assign({}, n, {
        id,
        parent: parent || null,
        kids: [],
      })

      delete o.children
      N.set(id, o)

      if (parent) {
        N.get(parent).kids.push(id)
      }

      walk(n.children, id)
    }
  }

  walk(D.nodes, null)

  const TOPS = D.nodes.map(n => n.id)
  const RELS = D.relations || []
  const JOURNEYS = D.journeys || []
  const depth = id => id.split('.').length

  const chain = id => {
    const c = []

    for (let x = id; x; x = N.get(x).parent) {
      c.unshift(x)
    }

    return c
  }

  const within = (a, b) => b === a || b.startsWith(a + '.') // a is ancestor-or-self of b
  const kidsOf = f => (f ? N.get(f).kids : TOPS)
  const isLeaf = id => !N.get(id).kids.length

  const esc = s =>
    String(s ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    )

  const inline = s =>
    esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')

  const md = s => {
    const out = []
    let list = null

    for (const line of String(s || '')
      .trim()
      .split('\n')) {
      const li = line.match(/^\s*[-*]\s+(.*)/)

      if (li) {
        ;(list = list || []).push('<li>' + inline(li[1]) + '</li>')
        continue
      }

      if (list) {
        out.push('<ul>' + list.join('') + '</ul>')
        list = null
      }

      if (line.trim()) {
        out.push('<p>' + inline(line) + '</p>')
      }
    }

    if (list) {
      out.push('<ul>' + list.join('') + '</ul>')
    }

    return out.join('').replace(/<\/p><p>/g, ' ')
  }

  const KIND = {
    actor: 'Actor',
    system: 'System',
    component: 'Component',
    ui: 'UI',
    endpoint: 'Endpoint',
    workflow: 'Workflow',
    store: 'Store',
    table: 'Table',
    queue: 'Queue',
    'daml-package': 'Daml package',
    template: 'Daml template',
    external: 'External',
  }

  const kindName = n => KIND[n.kind] || esc(n.kind)

  const OUT = {
    calls: 'Calls',
    reads: 'Reads',
    writes: 'Writes',
    emits: 'Emits to',
    triggers: 'Triggers',
    uses: 'Uses',
    interacts: 'Uses',
  }

  const IN = {
    calls: 'Called by',
    reads: 'Read by',
    writes: 'Written by',
    emits: 'Gets events from',
    triggers: 'Triggered by',
    uses: 'Used by',
    interacts: 'Used by',
  }

  // box that represents node id when the camera is on focus F (null = overview)
  const repIn = (id, F) => {
    const c = chain(id)

    if (!F) {
      return c[0]
    }

    if (within(F, id) && id !== F) {
      return c[depth(F)]
    }

    let k = Math.min(depth(F), c.length) - 1

    while (k < c.length - 1 && within(c[k], F)) {
      k++
    }

    return within(c[k], F) ? null : c[k]
  }

  // ── state + routing (#wallet-gateway, #journey-signIn-2) ──
  // zoom is the user's own zoom; fit (the default) instead shrinks each level to fit the window, down to
  // FIT_MIN; z is the zoom the current level is drawn at
  const st = { focus: null, journey: null, stop: 0, side: 'explore', zoom: 1, fit: true, z: 1 }
  const forwardHistory = []
  const FIT_MIN = 0.75

  const hashFor = () => {
    if (st.journey && st.focus === activeStop().focus) {
      const { step, focus, overview, detail } = activeStop()
      let suffix = ''

      if (overview) {
        suffix = '-overview'
      } else if (!detail) {
        suffix = focus ? '-at-' + focus.replace(/\./g, '-') : '-root'
      }

      return `journey-${st.journey.id}-${step + 1}${suffix}`
    }

    return (st.focus || '').replace(/\./g, '-')
  }

  const decodeHash = () => {
    try {
      return decodeURIComponent(location.hash.slice(1))
    } catch {
      return null
    }
  }

  const readHash = () => {
    forwardHistory.length = 0

    const h = decodeHash() ?? ''
    const jm = h.match(/^journey-([A-Za-z0-9]+)-(\d+)(?:(-overview)|-at-([A-Za-z0-9-]+)|(-root))?$/)
    const j = jm && JOURNEYS.find(x => x.id === jm[1])

    if (j) {
      st.journey = j
      st.side = 'journeys'
      const step = Math.min(Math.max(+jm[2] - 1, 0), j.steps.length - 1)
      const stops = journeyStops.get(j)
      const focus = jm[5] ? null : jm[4]?.replace(/-/g, '.')
      const linked = stops.findIndex(stop => stop.step === step && (jm[3] ? stop.overview : stop.focus === focus))

      st.stop = linked >= 0 ? linked : stops.findIndex(stop => stop.step === step && stop.detail)
      st.focus = activeStop().focus
      return
    }

    st.journey = null

    const id = h.replace(/-/g, '.')

    st.focus = N.has(id) ? id : null
  }

  // zoom and sidebar tab survive a reload (design serve reloads on every save); per browser tab, best effort
  const VIEW_KEY = 'diagrammer:view'

  const saveView = () => {
    try {
      sessionStorage.setItem(
        VIEW_KEY,
        JSON.stringify({
          zoom: st.zoom,
          fit: st.fit,
          side: st.side,
        }),
      )
    } catch {}
  }

  try {
    const v = JSON.parse(sessionStorage.getItem(VIEW_KEY) || 'null')

    if (v && v.zoom >= 0.4 && v.zoom <= 2) {
      st.zoom = v.zoom
    }

    if (v && typeof v.fit === 'boolean') {
      st.fit = v.fit
    }

    if (v && (v.side === 'explore' || v.side === 'journeys')) {
      st.side = v.side
    }
  } catch {}

  const receiver = s => (s.back ? s.from : s.to)
  const sender = s => (s.back ? s.to : s.from)
  const stepLabel = s => s.label || `${N.get(sender(s)).title} → ${N.get(receiver(s)).title}`
  const containsFocus = (scope, focus) => !scope || (!!focus && within(scope, focus))

  const sharedFocus = (from, to) => {
    let shared = from

    while (!containsFocus(shared, to)) {
      shared = N.get(shared).parent
    }

    return shared
  }

  const journeyStops = new Map()

  for (const journey of JOURNEYS) {
    const stops = []
    let previousFocus = null

    for (const [step, relation] of journey.steps.entries()) {
      const focus = N.get(receiver(relation)).parent
      const from = step === 0 ? N.get(sender(relation)).parent : previousFocus
      const entry = sharedFocus(from, focus)
      // Next can arrive from any ancestor even when the default entry is deeper.
      const path = [null, ...chain(focus)]

      for (const scope of path) {
        stops.push({
          step,
          focus: scope,
          entry: scope === entry,
          overview: scope === entry && scope !== focus,
          detail: scope === focus,
        })
      }

      previousFocus = focus
    }

    journeyStops.set(journey, stops)
  }

  const activeStop = () => journeyStops.get(st.journey)[st.stop]
  const activeStep = () => st.journey && st.journey.steps[activeStop().step]

  const stopIdentity = ({ step, focus }) => {
    const { from, to, label, back } = st.journey.steps[step]

    return JSON.stringify([step, focus, from, to, label, !!back])
  }

  const journeyHistoryState = () => {
    if (!st.journey || st.focus !== activeStop().focus || !forwardHistory.length) {
      return null
    }

    const stops = journeyStops.get(st.journey)

    return {
      journey: st.journey.id,
      current: stopIdentity(activeStop()),
      back: forwardHistory.map(({ stop, focus }) => ({
        stop: stopIdentity(stops[stop]),
        focus,
      })),
    }
  }

  const restoreJourneyHistory = () => {
    const saved = history.state

    if (!saved || !st.journey || saved.journey !== st.journey.id || saved.current !== stopIdentity(activeStop())) {
      return
    }

    const stops = journeyStops.get(st.journey)
    const indices = new Map(stops.map((stop, index) => [stopIdentity(stop), index]))

    for (const prior of saved.back) {
      const stop = indices.get(prior.stop)

      if (stop !== undefined && (prior.focus === null || N.has(prior.focus))) {
        forwardHistory.push({
          stop,
          focus: prior.focus,
        })
      }
    }
  }

  // ── layout ────────────────────────────────────────────────
  const stage = document.getElementById('stage')
  let current = null

  const sceneModel = F => {
    const inner = kidsOf(F)
    const edges = new Map()

    for (const r of RELS) {
      const ra = repIn(r.from, F),
        rb = repIn(r.to, F)
      const inA = !F || (within(F, r.from) && r.from !== F),
        inB = !F || (within(F, r.to) && r.to !== F)

      if (!(inA || inB) || !ra || !rb || ra === rb) {
        continue
      }

      const key = ra + '>' + rb

      if (!edges.has(key)) {
        edges.set(key, {
          a: ra,
          b: rb,
          rels: [],
        })
      }

      edges.get(key).rels.push(r)
    }

    const ctx = new Map() // context id → {in, out}

    for (const e of edges.values()) {
      for (const [x, dir] of [
        [e.a, 'out'],
        [e.b, 'in'],
      ]) {
        if (inner.includes(x)) {
          continue
        }

        if (!ctx.has(x)) {
          ctx.set(x, {
            in: 0,
            out: 0,
          })
        }

        ctx.get(x)[dir === 'out' ? 'in' : 'out']++ // ctx sends → incoming to frame
      }
    }

    let left = [],
      right = [],
      center = inner

    if (!F) {
      left = inner.filter(id => N.get(id).kind === 'actor')
      right = inner.filter(id => N.get(id).kind === 'external')
      center = inner.filter(id => !left.includes(id) && !right.includes(id))
    } else {
      for (const [id, c] of ctx) {
        ;(N.get(id).kind === 'actor' || c.in > c.out ? left : right).push(id)
      }
    }

    return {
      F,
      center,
      left,
      right,
      edges: [...edges.values()],
    }
  }

  // ── arrangement: which card goes in which grid slot ───────
  // Unless the design pins an `order`, cards are swapped between slots until the wires are short,
  // read top → bottom, pass behind no other card and cross as little as possible.
  const segCross = (a, b, c, d) => {
    const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]))

    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0
  }

  const segHitsRect = (a, b, r) => {
    // Liang–Barsky clip of segment a→b against rect r
    const dx = b[0] - a[0],
      dy = b[1] - a[1]
    let t0 = 0,
      t1 = 1

    for (const [p, q] of [
      [-dx, a[0] - r.x],
      [dx, r.x + r.w - a[0]],
      [-dy, a[1] - r.y],
      [dy, r.y + r.h - a[1]],
    ]) {
      if (!p) {
        if (q < 0) {
          return false
        }

        continue
      }

      const t = q / p

      if (p < 0) {
        t0 = Math.max(t0, t)
      } else {
        t1 = Math.min(t1, t)
      }

      if (t0 >= t1) {
        return false
      }
    }

    return true
  }

  // ids: cards to place; slots: [{x,y,w,h,c:[cx,cy]}], one per card; fixed: id → [x,y] of cards outside
  // the grid; sink(id): data (stores, tables, queues), which always takes the last slots, i.e. the bottom
  // row, where readers expect it. budget: rough count of operations to spend.
  // Returns { ids: the ids in slot order, cost: how cluttered that is (lower is better) }.
  const arrange = (ids, slots, edges, fixed, unit, sink, budget = 4e7) => {
    const n = ids.length,
      ix = new Map(ids.map((id, i) => [id, i])),
      sinks = ids.map(sink)

    // one wire per pair; a two-way pair has no "down" direction
    const E = [],
      byPair = new Map()

    for (const e of edges) {
      const a = ix.has(e.a) ? ix.get(e.a) : fixed.get(e.a),
        b = ix.has(e.b) ? ix.get(e.b) : fixed.get(e.b)

      if (a == null || b == null || (typeof a !== 'number' && typeof b !== 'number')) {
        continue
      }

      const key = [e.a, e.b].sort().join('>')

      if (byPair.has(key)) {
        byPair.get(key).flow = false
      } else {
        const x = { a, b, flow: typeof a === 'number' && typeof b === 'number' }

        byPair.set(key, x)
        E.push(x)
      }
    }

    const cost = at => {
      const pt = v => (typeof v === 'number' ? slots[at[v]].c : v)
      const segs = E.map(e => [pt(e.a), pt(e.b), e])
      let s = 0

      for (const [p, q, e] of segs) {
        s += Math.hypot(q[0] - p[0], q[1] - p[1]) / unit

        if (e.flow && q[1] < p[1] - 1) {
          s += 3
        }

        for (let k = 0; k < n; k++) {
          if (k !== e.a && k !== e.b && segHitsRect(p, q, slots[at[k]])) {
            s += 6
          }
        }
      }

      for (let i = 0; i < segs.length; i++) {
        for (let j = i + 1; j < segs.length; j++) {
          const A = segs[i][2],
            B = segs[j][2]

          if (A.a === B.a || A.a === B.b || A.b === B.a || A.b === B.b) {
            continue
          }

          if (segCross(segs[i][0], segs[i][1], segs[j][0], segs[j][1])) {
            s += 3
          }
        }
      }

      return s
    }

    // start from layers: callers above callees, so stores sink to the bottom (DFS drops cycle edges)
    const adj = ids.map(() => []),
      keep = ids.map(() => []),
      state = new Array(n).fill(0),
      topo = [],
      layer = new Array(n).fill(0)

    for (const e of edges) {
      if (ix.has(e.a) && ix.has(e.b)) {
        adj[ix.get(e.a)].push(ix.get(e.b))
      }
    }

    const dfs = u => {
      state[u] = 1

      for (const v of adj[u]) {
        // back edge: closes a cycle
        if (state[v] === 1) {
          continue
        }

        if (!state[v]) {
          dfs(v)
        }

        keep[u].push(v)
      }

      state[u] = 2
      topo.push(u)
    }

    for (let i = 0; i < n; i++) {
      if (!state[i]) {
        dfs(i)
      }
    }

    for (const u of topo.reverse()) {
      for (const v of keep[u]) {
        layer[v] = Math.max(layer[v], layer[u] + 1)
      }
    }

    const slotsOf = nodes => {
      const at = new Array(n)

      nodes.forEach((node, slot) => (at[node] = slot))

      return at
    }

    const seq = ids.map((_, i) => i)

    // a few deterministic shuffles as extra starting points, to escape a poor local optimum
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

    const shuffled = () => {
      const a = [...seq]

      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1))

        ;[a[i], a[j]] = [a[j], a[i]]
      }

      return a
    }

    const dataLast = order => [...order.filter(i => !sinks[i]), ...order.filter(i => sinks[i])]

    const starts = [[...seq].sort((a, b) => layer[a] - layer[b] || a - b), seq, shuffled(), shuffled(), shuffled()].map(
      dataLast,
    )

    // swap pairs while it helps, within a fixed budget so huge levels stay responsive
    const per = E.length * E.length + E.length * n + 1
    let evals = Math.floor(budget / per),
      best = null

    for (const start of starts) {
      if (evals <= 0) {
        break
      }

      const at = slotsOf(start)
      let c0 = cost(at),
        improved = true

      while (improved && evals > 0) {
        improved = false

        for (let i = 0; i < n && evals > 0; i++) {
          for (let j = i + 1; j < n && evals > 0; j++, evals--) {
            // data stays in the bottom slots
            if (sinks[i] !== sinks[j]) {
              continue
            }

            ;[at[i], at[j]] = [at[j], at[i]]
            const c = cost(at)

            if (c < c0 - 1e-6) {
              c0 = c
              improved = true
            } else {
              ;[at[i], at[j]] = [at[j], at[i]]
            }
          }
        }
      }

      if (!best || c0 < best.c - 1e-6) {
        best = { c: c0, at }
      }
    }

    const out = new Array(n)

    best.at.forEach((slot, node) => (out[slot] = ids[node]))

    return {
      ids: out,
      cost: best.c,
    }
  }

  const SINKS = new Set(['store', 'table', 'queue'])

  // focus|width bucket → { c: columns, ids in slot order }; keeps cards still across small resizes
  const ARRANGED = new Map()

  const layout = (m, W, H) => {
    const framed = !!m.F
    const narrow = W < 640,
      P = narrow ? 16 : 32,
      pos = new Map()
    const sw = Math.round(Math.min(220, Math.max(150, W * 0.16))),
      gapX = narrow ? 0 : 96
    const head = framed ? 46 : 0,
      pad = framed ? 24 : 0

    // side columns (rows when narrow)
    const placeSide = (ids, x, top, bottom, maxH) => {
      if (!ids.length) {
        return
      }

      const h = Math.min(maxH, Math.max(78, (bottom - top - 16 * (ids.length - 1)) / ids.length))
      const total = ids.length * h + (ids.length - 1) * 16
      let y = top + Math.max(0, (bottom - top - total) / 2)

      for (const id of ids) {
        pos.set(id, {
          x,
          y,
          w: sw,
          h,
          ctx: !!m.F,
        })
        y += h + 16
      }
    }

    const placeRow = (ids, y) => {
      const w = Math.min(200, (W - 2 * P - 12 * (ids.length - 1)) / Math.max(ids.length, 1))
      let x = P + Math.max(0, (W - 2 * P - ids.length * w - 12 * (ids.length - 1)) / 2)

      for (const id of ids) {
        pos.set(id, {
          x,
          y,
          w,
          h: 84,
          ctx: !!m.F,
        })
        x += w + 12
      }
    }

    // the grid's frame starts after the left column; its width grows past the window when the grid
    // needs it, and the scene then scrolls sideways
    const lw = !narrow && m.left.length ? sw + gapX : 0,
      rw = !narrow && m.right.length ? sw + gapX : 0
    let fx = P + lw,
      fy = P

    if (narrow && m.left.length) {
      placeRow(m.left, fy)
      fy += 84 + 44
    }

    const n = m.center.length,
      gap = narrow ? 28 : 64,
      bottomPad = narrow ? 0 : 64, // room for the floating controls
      availW = W - 2 * P - lw - rw - 2 * pad,
      availH = narrow ? 1e9 : H - 2 * P - head - pad - bottomPad

    // card size for c columns; cards never shrink below MIN_W on a wide screen, they scroll instead.
    // A card is tall enough for its summary: a one-line title with three summary lines, or a
    // two-line title with two; a level taller than the window scrolls
    const MIN_W = 200,
      MIN_H = 132,
      CARD_H = 140

    const geom = c => {
      const rows = Math.ceil(n / c),
        cw = (availW - gap * (c - 1)) / c,
        ch = (availH - gap * (rows - 1)) / rows
      const bw = narrow ? Math.min(cw, 270) : Math.max(MIN_W, Math.min(cw, 270)),
        bh = Math.max(MIN_H, Math.min(ch, CARD_H))

      return {
        c,
        rows,
        bw,
        bh,
        gridW: c * bw + (c - 1) * gap,
        gridH: rows * bh + (rows - 1) * gap,
        fit: Math.min(cw / 240, Math.min(ch, 160) / CARD_H),
      }
    }

    const slotsAt = (g, gx, gy) =>
      m.center.map((_, i) => {
        const r = Math.floor(i / g.c),
          c = i % g.c
        const inRow = Math.min(g.c, n - r * g.c),
          off = ((g.c - inRow) * (g.bw + gap)) / 2
        const x = gx + off + c * (g.bw + gap),
          y = gy + r * (g.bh + gap)

        return {
          x,
          y,
          w: g.bw,
          h: g.bh,
          c: [x + g.bw / 2, y + g.bh / 2],
        }
      })

    // the column count that best fits the window
    let fitG = geom(1)

    for (let c = 2; c <= n; c++) {
      const g = geom(c)

      if (g.fit > fitG.fit + 0.01) {
        fitG = g
      }
    }

    const pinned = m.F ? !!N.get(m.F).ordered : !!D.ordered
    let g = fitG,
      order = m.center

    if (!narrow && !pinned && n > 2) {
      // try a few column counts around the fitting one and keep the least cluttered; scrolling costs a
      // little, so a wider (or taller) grid wins only when it untangles the wires
      const key = (m.F || '') + '|' + Math.round(availW / 300) + (st.fit ? '|fit' : '')

      if (!ARRANGED.has(key)) {
        const cands = []

        for (let c = Math.max(1, fitG.c - 1); c <= Math.min(n, fitG.c + 3); c++) {
          cands.push(geom(c))
        }

        const sink = id => SINKS.has(N.get(id).kind)
        let pick = null

        for (const cg of cands) {
          // grid at the origin; side cards sit beside it, level with its middle
          const fixed = new Map()

          for (const id of m.left) {
            fixed.set(id, [-pad - gapX - sw / 2, cg.gridH / 2])
          }

          for (const id of m.right) {
            fixed.set(id, [cg.gridW + pad + gapX + sw / 2, cg.gridH / 2])
          }

          const r = arrange(m.center, slotsAt(cg, 0, 0), m.edges, fixed, cg.bw + gap, sink, 4e7 / cands.length)

          // a grid wider than the window hides whole columns; one taller only scrolls down, unless the
          // level is fitted to the window, where either one shrinks it
          const scroll =
            12 * (Math.max(0, cg.gridW - availW) / (cg.bw + gap)) +
            (st.fit ? 12 : 1) * (Math.max(0, cg.gridH - availH) / (cg.bh + gap))
          const total = r.cost + 3 * scroll

          if (!pick || total < pick.total - 1e-6) {
            pick = { total, c: cg.c, ids: r.ids }
          }
        }

        ARRANGED.set(key, pick)
      }

      const a = ARRANGED.get(key)

      g = geom(a.c)
      order = a.ids
    }

    const fw = Math.max(availW, g.gridW) + 2 * pad,
      fh = narrow ? g.gridH + head + pad * 2 : Math.max(H - 2 * P - bottomPad, g.gridH + head + pad * 2)
    const gx = fx + pad + (fw - 2 * pad - g.gridW) / 2,
      gy = fy + head + Math.max(pad, (fh - head - g.gridH) / 2)
    const slots = slotsAt(g, gx, gy)

    order.forEach((id, i) => {
      const { x, y, w, h } = slots[i]

      pos.set(id, {
        x,
        y,
        w,
        h,
      })
    })

    // side cards follow the grid cards they wire to (unless the overview's order is pinned)
    const bary = id => {
      let s = 0,
        k = 0

      for (const e of m.edges) {
        const p = pos.get(e.a === id ? e.b : e.b === id ? e.a : null)

        if (!p) {
          continue
        }

        s += p.y + p.h / 2
        k++
      }

      return k ? s / k : 1e9
    }

    const follow = ids => (m.F || !pinned ? [...ids].sort((a, b) => bary(a) - bary(b)) : ids)
    const sceneW = narrow ? W : Math.max(W, fx + fw + rw + P)
    let sceneH = Math.max(H, fy + fh + P + bottomPad)

    if (narrow) {
      if (m.right.length) {
        placeRow(m.right, fy + fh + 44)
        sceneH = fy + fh + 44 + 84 + P
      }

      sceneH += 120 // room for the step bar
    } else {
      placeSide(follow(m.left), P, fy + head, fy + fh, Math.max(g.bh, 110))
      placeSide(follow(m.right), fx + fw + gapX, fy + head, fy + fh, Math.max(g.bh, 110))
    }

    return {
      pos,
      frame: framed ? { x: fx, y: fy, w: fw, h: fh } : null,
      W: sceneW,
      H: sceneH,
    }
  }

  // ── drawing ───────────────────────────────────────────────
  const anchor = (r, tx, ty) => {
    const cx = r.x + r.w / 2,
      cy = r.y + r.h / 2,
      dx = tx - cx,
      dy = ty - cy
    const t = Math.min(dx ? (r.w / 2 + 4) / Math.abs(dx) : Infinity, dy ? (r.h / 2 + 4) / Math.abs(dy) : Infinity)

    return [cx + dx * t, cy + dy * t]
  }

  const wire = (A, B, bend) => {
    const [ax, ay] = anchor(A, B.x + B.w / 2, B.y + B.h / 2),
      [bx, by] = anchor(B, A.x + A.w / 2, A.y + A.h / 2)
    const mx = (ax + bx) / 2,
      my = (ay + by) / 2,
      len = Math.hypot(bx - ax, by - ay) || 1
    const nx = (-(by - ay) / len) * bend,
      ny = ((bx - ax) / len) * bend
    const cx = mx + nx * 2,
      cy = my + ny * 2

    const at = t => [
      (1 - t) ** 2 * ax + 2 * (1 - t) * t * cx + t ** 2 * bx,
      (1 - t) ** 2 * ay + 2 * (1 - t) * t * cy + t ** 2 * by,
    ]

    return {
      d: `M${ax},${ay} Q${cx},${cy} ${bx},${by}`,
      ax,
      ay,
      lx: mx + nx,
      ly: my + ny,
      at,
      side: Math.sign(nx),
    }
  }

  // place a label on the wire where it overlaps no box and no other label
  const placeLabel = (w, size, rects, taken, near = false) => {
    const [lw, lh] = size

    const hit = (x, y) =>
      [...rects, ...taken].some(
        r => x - lw / 2 < r.x + r.w && x + lw / 2 > r.x && y - lh / 2 < r.y + r.h && y + lh / 2 > r.y,
      )

    const take = (x, y) => {
      taken.push({
        x: x - lw / 2,
        y: y - lh / 2,
        w: lw,
        h: lh,
      })

      return [x, y]
    }

    for (const t of [0.5, 0.4, 0.6, 0.3, 0.7, 0.22, 0.78]) {
      let [x, y] = w.at(t)

      if (w.side) {
        x += w.side * (lw / 2 + 6)
      }

      if (!hit(x, y)) {
        return take(x, y)
      }
    }

    // no clear spot: the wire keeps its tooltip
    if (!near) {
      return null
    }

    // a hovered card's label may move off its wire into the nearest gap, but never onto a card
    for (const d of [16, 30, 46, 64, 86, 110]) {
      for (const t of [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9]) {
        const [x, y] = w.at(t)

        for (const [dx, dy] of [
          [0, -d],
          [0, d],
          [lw / 2 + d, 0],
          [-lw / 2 - d, 0],
        ]) {
          if (!hit(x + dx, y + dy)) {
            return take(x + dx, y + dy)
          }
        }
      }
    }

    return null
  }

  const pill = txt => [Math.min(240, txt.length * 6.7 + 20), 26]

  const edgeLabel = e => {
    if (e.rels.length === 1) {
      return e.rels[0].label || e.rels[0].kind
    }

    const kinds = {}

    for (const r of e.rels) {
      kinds[r.kind] = (kinds[r.kind] || 0) + 1
    }

    return Object.entries(kinds)
      .map(([k, n]) => (n > 1 ? `${k} ×${n}` : k))
      .join(', ')
  }

  const short = (s, max) => (s.length > max ? s.slice(0, max - 1) + '…' : s)
  const STYLE = { reads: 'dash', writes: '', emits: 'dot', triggers: 'dot', uses: 'dash' }
  const labelHtml = (e, txt, xy, cls) =>
    `<span class="elabel${cls}" data-a="${esc(e.a)}" data-b="${esc(e.b)}" style="left:${xy[0]}px;top:${xy[1]}px" title="${esc(e.rels.map(r => `${r.kind}: ${r.label || ''}`).join('\n'))}">${esc(txt)}</span>`

  const boxHtml = (id, p) => {
    const n = N.get(id),
      kids = n.kids.length
    const badge = kids
      ? `<span class="badge" title="${kids} inside">${ic('zoom')}${kids}</span>`
      : n.code
        ? `<span class="badge" title="Has code">${ic('code')}</span>`
        : `<span class="badge" title="Details">${ic('info')}</span>`
    const sub =
      p.ctx && n.parent
        ? `<span class="s">in ${esc(N.get(n.parent).title)}</span>`
        : `<span class="s">${esc(n.summary)}</span>`

    return `<button class="box k-${esc(n.kind)}${p.ctx ? ' ctx' : ''}${p.h < 100 ? ' compact' : ''}" data-id="${esc(id)}" style="left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px" title="${esc(n.summary)}">
    <span class="k">${kindName(n)}</span><b${n.title.length > 24 ? ' class="long"' : ''}>${esc(n.title).replace(/\//g, '/<wbr>')}</b>${sub}${badge}</button>`
  }

  const renderGraph = (F, el, step) => {
    const m = sceneModel(F)
    const W = el.clientWidth,
      H = el.clientHeight

    // fit: lay the level out for a bigger window drawn smaller, and keep the first scale at which it
    // fits whole; a level too big even at FIT_MIN scrolls down. A phone only fits sideways (it stacks)
    let L, z

    if (!st.fit) {
      L = layout(m, W, H)
      z = st.zoom
    } else {
      // otherwise keep the layout that shows the most of the level at the largest size
      let best = -1

      for (const s of W < 640 ? [1] : [1, 0.9, 0.8, FIT_MIN]) {
        const l = layout(m, W / s, H / s),
          r = Math.min(1, W / l.W, W < 640 ? 1 : H / l.H)

        if (r > best + 1e-3) {
          ;[L, best] = [l, r]
        }

        // fits whole at this scale
        if (r >= s - 1e-3) {
          break
        }
      }

      z = Math.max(FIT_MIN, best)
    }

    const hot = step && { a: repIn(sender(step), F), b: repIn(receiver(step), F) }
    const seen = new Set(m.edges.map(e => e.a + '>' + e.b))
    let svg = '',
      hotSvg = ''
    const labels = [],
      taken = []

    const rects = [...L.pos.values()].map(p => ({
      x: p.x - 4,
      y: p.y - 4,
      w: p.w + 8,
      h: p.h + 8,
    }))

    if (L.frame) {
      rects.push({
        x: L.frame.x,
        y: L.frame.y,
        w: L.frame.w,
        h: 42,
      })
    }

    const wide = W >= 640

    // a busy scene keeps its labels for the hovered card's wires (see light())
    const quiet = wide && HOVER.matches && m.edges.length > QUIET_AT,
      wires = []

    // the journey's active wire goes first, so its label gets the best spot
    if (hot && hot.a && hot.b && hot.a !== hot.b && L.pos.get(hot.a) && L.pos.get(hot.b)) {
      const w = wire(L.pos.get(hot.a), L.pos.get(hot.b), 0)

      hotSvg = `<path class="hot" d="${w.d}" pathLength="1" marker-end="url(#ahh)"></path><circle class="hot" cx="${w.ax}" cy="${w.ay}" r="4"/>`
      const txt = short(step.label || '', 60)
      const size = [Math.min(260, txt.length * 6.7 + 20), txt.length > 34 ? 44 : 26]
      const xy = placeLabel(w, size, rects, taken, true) || [w.lx, w.ly - 16]

      if (wide && txt) {
        labels.push(`<span class="elabel hot" style="left:${xy[0]}px;top:${xy[1]}px">${esc(txt)}</span>`)
      }
    }

    for (const e of m.edges) {
      const A = L.pos.get(e.a),
        B = L.pos.get(e.b)

      if (!A || !B || !wide) {
        continue
      }

      const isHot = hot && ((e.a === hot.a && e.b === hot.b) || (e.a === hot.b && e.b === hot.a))
      const w = wire(A, B, seen.has(e.b + '>' + e.a) ? 14 : 0)
      const cls = e.rels.length === 1 ? STYLE[e.rels[0].kind] || '' : ''

      svg += `<g class="${hot ? 'dim' : ''}" data-a="${esc(e.a)}" data-b="${esc(e.b)}"><path class="${cls}" d="${w.d}" marker-end="url(#ah)"><title>${esc(e.rels.map(r => `${r.kind}: ${r.label || ''}`).join('\n'))}</title></path><circle cx="${w.ax}" cy="${w.ay}" r="3.5"/></g>`
      const txt = short(edgeLabel(e), 34)

      if (!isHot) {
        wires.push({
          e,
          w,
          txt,
        })
      }

      const xy = !isHot && !quiet && placeLabel(w, pill(txt), rects, taken)

      if (xy) {
        labels.push(labelHtml(e, txt, xy, hot ? ' dim' : ''))
      }
    }

    const fn = F && N.get(F)
    const boxes = [...L.pos].map(([id, p]) => boxHtml(id, p)).join('')
    const defs = `<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1,1L9,5L1,9" fill="none" stroke="var(--wire)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker>
    <marker id="ahl" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1,1L9,5L1,9" fill="none" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker>
    <marker id="ahh" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1,1L9,5L1,9" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>`
    const frame = L.frame
      ? `<div class="frame" style="left:${L.frame.x}px;top:${L.frame.y}px;width:${L.frame.w}px;height:${L.frame.h}px"><div class="fh k-${esc(fn.kind)}"><i class="dot"></i><b>${esc(fn.title)}</b><span class="chip">${kindName(fn)}</span>${fn.tech ? `<span class="tech">${esc(fn.tech)}</span>` : ''}</div></div>`
      : ''

    const width = Math.max(W, L.W * z)
    const height = Math.max(H, L.H * z)
    const target = hot && L.pos.get(hot.b)
    const left = target ? Math.min(width - W, Math.max(0, (target.x + target.w / 2) * z - W / 2)) : (width - W) / 2
    const top = target ? Math.min(height - H, Math.max(0, (target.y + target.h / 2) * z - H / 2)) : 0
    let gutterLeft = W / 2
    let gutterRight = W / 2
    let gutterTop = H / 2
    let gutterBottom = H / 2

    if (width === W && height === H) {
      const centerX = L.W / 2
      const centerY = H / (2 * z)
      let anchor = target
      let closest = Infinity

      if (!anchor) {
        for (const card of L.pos.values()) {
          const distance = (card.x + card.w / 2 - centerX) ** 2 + (card.y + card.h / 2 - centerY) ** 2

          if (distance < closest) {
            closest = distance
            anchor = card
          }
        }
      }

      if (anchor) {
        const x = (W - L.W * z) / 2 + anchor.x * z
        const y = anchor.y * z
        const visibleX = Math.min(24, anchor.w * z)
        const visibleY = Math.min(24, anchor.h * z)

        gutterLeft = Math.max(0, Math.min(gutterLeft, W - x - visibleX))
        gutterRight = Math.max(0, Math.min(gutterRight, x + anchor.w * z - visibleX))
        gutterTop = Math.max(0, Math.min(gutterTop, H - y - visibleY))
        gutterBottom = Math.max(0, Math.min(gutterBottom, y + anchor.h * z - visibleY))
      }
    }

    el.innerHTML = `<div class="pan-space" style="width:${width + gutterLeft + gutterRight}px;height:${height + gutterTop + gutterBottom}px;padding:${gutterTop}px ${gutterRight}px ${gutterBottom}px ${gutterLeft}px"><div class="canvas" style="width:${L.W}px;height:${L.H}px;zoom:${z}">${frame}<svg class="wires" width="${L.W}" height="${L.H}">${defs}${svg}${hotSvg}</svg><div class="elabels">${labels.join('')}</div><div class="elabels pop"></div>${boxes}</div></div>`
    el._quiet = quiet && { wires, rects, taken }

    if (hot) {
      el.querySelector(`.box[data-id="${CSS.escape(hot.a || '')}"]`)?.classList.add('from')
      el.querySelector(`.box[data-id="${CSS.escape(hot.b || '')}"]`)?.classList.add('ring')
    }

    el._home = {
      left: gutterLeft + left,
      top: gutterTop + top,
      width: W,
      height: H,
    }

    // show as many summary lines as fit under the title
    for (const b of el.querySelectorAll('.box')) {
      const sEl = b.querySelector('.s')

      if (!sEl) {
        continue
      }

      const lines = Math.min(3, Math.floor((b.clientHeight - sEl.offsetTop - 12) / 18.2))

      if (lines < 1) {
        sEl.style.display = 'none'
      } else {
        sEl.style.webkitLineClamp = String(lines)
      }
    }

    return z
  }

  // ── hover: light up one card's wires, dim the rest ────────
  const HOVER = matchMedia('(hover: hover)'),
    QUIET_AT = 8 // more wires than this: labels show only for the hovered card

  const light = id => {
    const cv = current && current.querySelector('.canvas')

    if (!cv || cv._lit === id) {
      return
    }

    cv._lit = id
    cv.classList.toggle('lit', !!id)

    for (const x of cv.querySelectorAll('.on')) {
      x.classList.remove('on')
    }

    const pop = cv.querySelector('.elabels.pop')

    if (pop) {
      pop.innerHTML = ''
    }

    if (!id) {
      return
    }

    const mine = x => x.dataset.a === id || x.dataset.b === id
    const near = new Set([id])

    for (const g of cv.querySelectorAll('.wires g[data-a]')) {
      if (mine(g)) {
        g.classList.add('on')
        near.add(g.dataset.a)
        near.add(g.dataset.b)
      }
    }

    for (const l of cv.querySelectorAll('.elabel[data-a]')) {
      if (mine(l)) {
        l.classList.add('on')
      }
    }

    for (const b of cv.querySelectorAll('.box')) {
      if (near.has(b.dataset.id)) {
        b.classList.add('on')
      }
    }

    const q = current._quiet

    if (q && pop) {
      // place only this card's labels, so each gets a spot near its own wire
      const taken = [...q.taken]

      pop.innerHTML = q.wires
        .filter(x => x.e.a === id || x.e.b === id)
        .map(x => {
          // a short wire between neighbours has no clear spot on it: the label then sits just beside it
          const xy = placeLabel(x.w, pill(x.txt), q.rects, taken, true)

          return xy ? labelHtml(x.e, x.txt, xy, ' on') : ''
        })
        .join('')
    }
  }

  const renderLeaf = (id, el) => {
    const n = N.get(id)

    const group = (rels, side, names) => {
      const g = {}

      for (const r of rels) {
        ;(g[names[r.kind]] = g[names[r.kind]] || []).push(r)
      }

      return Object.entries(g)
        .map(
          ([h, rs]) =>
            `<h3>${h}</h3><ul class="rels">${rs
              .map(r => {
                const o = N.get(r[side])

                return `<li><button class="rel" data-go="${esc(o.id)}"><b>${esc(o.title)}</b>${r.label ? `<small>${esc(r.label)}</small>` : ''}${ic('chev')}</button></li>`
              })
              .join('')}</ul>`,
        )
        .join('')
    }

    const inJ = []
    const outs = group(
        RELS.filter(r => r.from === id),
        'to',
        OUT,
      ),
      ins = group(
        RELS.filter(r => r.to === id),
        'from',
        IN,
      )

    for (const j of JOURNEYS) {
      j.steps.forEach((s, i) => {
        if (s.from === id || s.to === id) {
          inJ.push({
            j,
            i,
          })
        }
      })
    }

    const pseudo = n.code?.pseudo
    const journeys = inJ.length
      ? `<h3>In journeys</h3><ul class="rels">${inJ.map(({ j, i }) => `<li><button class="rel" data-journey="${esc(j.id)}" data-step="${i}"><b>${esc(j.title)} (step ${i + 1})</b>${j.steps[i].label ? `<small>${esc(j.steps[i].label)}</small>` : ''}${ic('chev')}</button></li>`).join('')}</ul>`
      : ''

    const code = pseudo
      ? `<div class="code"><div class="code-header"><span>Pseudocode</span><button class="btn" id="copy">Copy</button></div>
        <pre><code>${esc(pseudo)}</code></pre></div>`
      : ''

    el.innerHTML = `<div class="detail k-${esc(n.kind)}"><div class="dh">
      <div class="meta"><span class="chip"><i class="dot"></i>${kindName(n)}</span>${n.tech ? `<span class="chip">${esc(n.tech)}</span>` : ''}</div>
      <h2>${esc(n.title)}</h2><p class="lead">${esc(n.summary)}</p>
      ${n.description ? `<div class="desc">${md(n.description)}</div>` : ''}</div>
    ${code}<div class="dr">${outs}${ins}${journeys}</div></div>`
  }

  const hasRenderedSize = el => el._home && el.clientWidth === el._home.width && el.clientHeight === el._home.height

  const rememberPan = el => {
    if (hasRenderedSize(el)) {
      el._offsetX = el.scrollLeft - el._home.left
      el._offsetY = el.scrollTop - el._home.top
    }
  }

  const render = (el, preservePan = false, focus = st.focus, step = activeStep()) => {
    const leaf = focus && isLeaf(focus)
    const dragging = preservePan && pan?.el === el
    const offsetX = preservePan ? (el._offsetX ?? 0) : 0
    const offsetY = preservePan ? (el._offsetY ?? 0) : 0

    if (!dragging) {
      endPan()
    }

    el.className = 'scene' + (leaf ? ' leaf' : ' pan') + (step ? ' jbar' : '')

    if (leaf) {
      renderLeaf(focus, el)
    } else if (el.clientWidth && el.clientHeight) {
      const z = renderGraph(focus, el, step)

      if (focus === st.focus) {
        st.z = z
      }

      el.scrollLeft = el._home.left + offsetX
      el.scrollTop = el._home.top + offsetY
      rememberPan(el)

      if (dragging) {
        el.classList.add('panning')
        pan.x = pan.lastX
        pan.y = pan.lastY
        pan.l = el.scrollLeft
        pan.t = el.scrollTop
      }
    }
  }

  // ── camera ────────────────────────────────────────────────
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')

  const rectOf = (scene, id) => {
    if (!scene || id == null) {
      return null
    }

    const b = scene.querySelector(`.box[data-id="${CSS.escape(id)}"]`)

    if (!b) {
      return null
    }

    const s = stage.getBoundingClientRect(),
      r = b.getBoundingClientRect()

    return {
      x: r.left - s.left,
      y: r.top - s.top,
      w: r.width,
      h: r.height,
    }
  }

  const into = r => {
    const W = stage.clientWidth,
      H = stage.clientHeight

    return `translate(${r.x}px,${r.y}px) scale(${r.w / W},${r.h / H})`
  }

  const outOf = r => {
    const W = stage.clientWidth,
      H = stage.clientHeight,
      sx = W / r.w,
      sy = H / r.h

    return `translate(${-r.x * sx}px,${-r.y * sy}px) scale(${sx},${sy})`
  }

  const makeScene = (focus, step, before = null) => {
    const el = document.createElement('div')

    el.addEventListener('scroll', () => rememberPan(el))
    stage.insertBefore(el, before)
    render(el, false, focus, step)

    return el
  }

  const cameraAnimations = (old, next, from, to, direction) => {
    const opts = { duration: 460, easing: 'cubic-bezier(.2,.7,.2,1)' }
    const target =
      direction !== 'exit' && direction !== 'fade' && to && (rectOf(old, to) || rectOf(old, repIn(to, from)))
    const back =
      !target &&
      direction !== 'enter' &&
      direction !== 'fade' &&
      from &&
      (rectOf(next, from) || rectOf(next, repIn(from, to)))

    if (target || back) {
      const entering = target ? into(target) : outOf(back)
      const leaving = target ? outOf(target) : into(back)

      return [
        next.animate(
          {
            transform: [entering, 'none'],
            opacity: [0, 1],
          },
          opts,
        ),
        old.animate(
          {
            transform: ['none', leaving],
            opacity: [1, 0],
          },
          opts,
        ),
      ]
    }

    return [
      old.animate(
        { opacity: [1, 0] },
        {
          duration: 200,
          fill: 'forwards',
        },
      ),
      next.animate({ opacity: [0, 1] }, { duration: 260 }),
    ]
  }

  const traverseAnimations = scene => {
    const path = scene.querySelector('.wires path.hot')

    if (path) {
      return [
        path.animate(
          {
            strokeDasharray: ['1', '1'],
            strokeDashoffset: ['1', '0'],
          },
          {
            duration: 320,
            easing: 'ease-out',
          },
        ),
      ]
    }

    const receiverCard = scene.querySelector('.box.ring')

    if (receiverCard) {
      return [
        receiverCard.animate(
          [
            { boxShadow: '0 0 0 2px var(--focus)' },
            { boxShadow: '0 0 0 7px var(--focus)' },
            { boxShadow: '0 0 0 2px var(--focus)' },
          ],
          {
            duration: 320,
            easing: 'ease-in-out',
          },
        ),
      ]
    }

    return []
  }

  let finishTransition = null

  reduce.addEventListener('change', () => {
    if (reduce.matches) {
      finishTransition?.()
    }
  })

  const runTransition = (next, temporary, sequence) => {
    let animations = []

    const finish = () => {
      finishTransition = null

      for (const animation of animations) {
        animation.cancel()
      }

      for (const scene of temporary) {
        scene.remove()
      }

      next.querySelector('.wires path.hot')?.style.removeProperty('visibility')
      next.inert = false
    }

    const play = async leg => {
      animations = leg
      await Promise.allSettled(leg.map(animation => animation.finished))

      return finishTransition === finish
    }

    for (const scene of temporary) {
      scene.inert = true
    }

    finishTransition = finish
    sequence(play).finally(() => {
      if (finishTransition === finish) {
        finish()
      }
    })
  }

  const show = (prevFocus, prevStep) => {
    finishTransition?.()

    const step = activeStep()
    const journeyMove = prevStep !== undefined
    const traverse =
      journeyMove &&
      (!prevStep ||
        sender(prevStep) !== sender(step) ||
        receiver(prevStep) !== receiver(step) ||
        repIn(sender(prevStep), prevFocus) !== repIn(sender(step), st.focus) ||
        repIn(receiver(prevStep), prevFocus) !== repIn(receiver(step), st.focus))
    const animate = !reduce.matches && stage.clientWidth && stage.clientHeight
    const old = current

    if (old && prevFocus === st.focus) {
      render(old)
      paintChrome()

      if (animate && traverse) {
        runTransition(old, [], play => play(traverseAnimations(old)))
      }

      return
    }

    const next = makeScene(st.focus, step)

    current = next
    paintChrome()

    if (!old || !animate) {
      old?.remove()
    } else if (journeyMove) {
      const wire = traverse && next.querySelector('.wires path.hot')
      let direction = 'fade'

      if (wire) {
        wire.style.visibility = 'hidden'
      }

      if (containsFocus(prevFocus, st.focus)) {
        direction = 'enter'
      } else if (containsFocus(st.focus, prevFocus)) {
        direction = 'exit'
      }

      next.inert = true
      runTransition(next, [old], async play => {
        if (!(await play(cameraAnimations(old, next, prevFocus, st.focus, direction)))) {
          return
        }

        old.remove()

        if (wire) {
          wire.style.removeProperty('visibility')
        }

        if (traverse) {
          await play(traverseAnimations(next))
        }
      })
    } else {
      runTransition(next, [old], play => play(cameraAnimations(old, next, prevFocus, st.focus)))
    }
  }

  const go = (focus, prevStep) => {
    const prev = st.focus

    st.focus = focus

    if (st.journey && prevStep === undefined) {
      const step = activeStop().step
      const index = journeyStops.get(st.journey).findIndex(stop => stop.step === step && stop.focus === focus)

      if (index >= 0) {
        st.stop = index
      }
    }

    const h = hashFor()
    const url = h ? '#' + h : location.pathname + location.search

    history.replaceState(journeyHistoryState(), '', url)

    show(prev, prevStep)
  }

  const goStop = (index, prevStep = activeStep()) => {
    const stops = journeyStops.get(st.journey)

    if (index < 0 || index >= stops.length) {
      return
    }

    st.stop = index
    go(activeStop().focus, prevStep)
  }

  const stepEntry = step => journeyStops.get(st.journey).findIndex(stop => stop.step === step && stop.entry)

  const goStep = (step, prevStep = activeStep()) => {
    forwardHistory.length = 0
    goStop(stepEntry(step), prevStep)
  }

  const nextJourneyStop = () => {
    const stops = journeyStops.get(st.journey)
    const stop = activeStop()
    const nextStep = st.journey.steps[stop.step + 1]

    if (!stop.detail) {
      return stops.findIndex(candidate => candidate.step === stop.step && candidate.detail)
    }

    if (!nextStep) {
      return -1
    }

    const detail = N.get(receiver(nextStep)).parent
    const entry = sharedFocus(st.focus, detail)

    return stops.findIndex(candidate => candidate.step === stop.step + 1 && candidate.focus === entry)
  }

  const forward = () => {
    const index = nextJourneyStop()

    if (index < 0) {
      return
    }

    forwardHistory.push({
      stop: st.stop,
      focus: st.focus,
    })
    goStop(index)
  }

  const backStep = () => {
    const prior = forwardHistory.pop()

    if (prior) {
      const prevStep = activeStep()

      st.stop = prior.stop
      go(prior.focus, prevStep)
      return
    }

    goStop(stepEntry(activeStop().step - 1))
  }

  const startJourney = (id, i) => {
    const prevStep = activeStep()

    st.journey = JOURNEYS.find(j => j.id === id)
    st.side = 'journeys'
    saveView()
    goStep(i || 0, prevStep)
  }

  const endJourney = () => {
    forwardHistory.length = 0
    st.journey = null
    go(st.focus)
  }

  // pinch keeps fine values (rounding each small step would stick below 60%); buttons and keys step by 10%
  const setZoom = z => {
    // code pages have no zoom
    if (st.focus && isLeaf(st.focus)) {
      return
    }

    finishTransition?.()
    st.fit = false
    st.zoom = Math.round(Math.min(2, Math.max(0.4, z)) * 1000) / 1000

    if (current) {
      rememberPan(current)
      render(current, true)
    }

    paintZoom()
    saveView()
  }

  const stepZoom = dir =>
    setZoom(dir > 0 ? (Math.floor(st.z * 10 + 1e-6) + 1) / 10 : (Math.ceil(st.z * 10 - 1e-6) - 1) / 10)

  const fitZoom = () => {
    if (st.focus && isLeaf(st.focus)) {
      return
    }

    finishTransition?.()
    st.fit = true

    if (current) {
      render(current)
    }

    paintZoom()
    saveView()
  }

  // ── chrome: header, breadcrumbs, sidebar, floating controls ──
  const $ = id => document.getElementById(id)
  const modeButton = $('modebtn')
  const root = document.documentElement
  const systemDark = matchMedia('(prefers-color-scheme: dark)')
  const crumbs = $('crumbs'),
    pexplore = $('pexplore'),
    pjourneys = $('pjourneys')

  const isDark = () => (root.dataset.mode ? root.dataset.mode === 'dark' : systemDark.matches)

  const paintMode = () => {
    const dark = isDark()

    modeButton.setAttribute('aria-pressed', String(dark))
    modeButton.innerHTML = ic(dark ? 'sun' : 'moon')
  }

  modeButton.addEventListener('click', () => {
    const mode = isDark() ? 'light' : 'dark'

    root.dataset.mode = mode
    paintMode()

    try {
      localStorage.setItem('diagrammer:mode', mode)
    } catch {}
  })
  systemDark.addEventListener('change', paintMode)
  paintMode()
  modeButton.hidden = false

  $('title').textContent = D.title || 'Architecture'
  document.title = D.title || document.title
  $('stats').innerHTML = `
    <div><dt>Nodes</dt><dd>${N.size}</dd></div>
    <div><dt>Relations</dt><dd>${RELS.length}</dd></div>
    <div><dt>${JOURNEYS.length === 1 ? 'Journey' : 'Journeys'}</dt><dd>${JOURNEYS.length}</dd></div>`

  const paintZoom = () => {
    $('zreset').textContent = Math.round(st.z * 100) + '%'
    $('zfit').setAttribute('aria-pressed', String(st.fit))
    $('zoomctl').hidden = !!(st.focus && isLeaf(st.focus))
  }

  const treeHtml = () => {
    const open = new Set(st.focus ? chain(st.focus) : [])
    const rows = []

    const add = (ids, d) => {
      for (const id of ids) {
        const n = N.get(id)

        rows.push(
          `<li><button class="ti k-${esc(n.kind)}${open.has(id) ? ' open' : ''}" data-go="${esc(id)}" style="--d:${d}"${id === st.focus ? ' aria-current="true"' : ''}><i class="dot"></i><span class="t">${esc(n.title)}</span>${n.kids.length ? `<small>${n.kids.length}</small>` : ''}</button></li>`,
        )

        if (open.has(id)) {
          add(n.kids, d + 1)
        }
      }
    }

    add(TOPS, 0)

    return `<p class="slabel">Elements</p><ul class="tree"><li><button class="ti${st.focus ? '' : ' open'}" data-go=""${st.focus ? '' : ' aria-current="true"'}>${ic('layers')}<span class="t">Overview</span></button></li>${rows.join('')}</ul>`
  }

  const journeysHtml = () => {
    if (!JOURNEYS.length) {
      return '<p class="muted">No journeys in this design yet.</p>'
    }

    const j = st.journey

    if (!j) {
      return `<ul class="jlist" aria-label="Journeys">${JOURNEYS.map(
        x =>
          `<li><button class="jcard" data-journey="${esc(x.id)}"><span class="jcopy"><b>${esc(x.title)}</b><small>${x.steps.length} steps${x.actor && N.has(x.actor) ? ' with ' + esc(N.get(x.actor).title) : ''}</small></span>${ic('chev')}</button></li>`,
      ).join('')}</ul>`
    }

    return `<div class="jhead"><button class="iconbtn" id="jclose" aria-label="Back to journeys">${ic('back')}</button><h3>${esc(j.title)}</h3></div>
            <ol class="steps">${j.steps
              .map(
                (s, i) =>
                  `<li><button class="step" data-step="${i}"${i === activeStop().step ? ' aria-current="step"' : ''}><span class="n">${i + 1}</span><span class="l">${esc(stepLabel(s))}</span></button></li>`,
              )
              .join('')}</ol>`
  }

  // the sidebar and breadcrumbs are redrawn on every change: remember which button had focus
  const focusSel = el => {
    const box = el && el.closest && el.closest('#side, #crumbs')

    if (!box || el.tagName !== 'BUTTON') {
      return null
    }

    if (el.id) {
      return '#' + CSS.escape(el.id)
    }

    for (const a of ['data-go', 'data-journey', 'data-step']) {
      if (el.hasAttribute(a)) {
        return `#${box.id} [${a}="${CSS.escape(el.getAttribute(a))}"]`
      }
    }

    return null
  }

  const paintChrome = () => {
    const path = st.focus ? chain(st.focus) : []
    const had = document.activeElement,
      sel = focusSel(had),
      inCrumbs = !!(sel && had.closest('#crumbs'))

    crumbs.innerHTML = [`<button data-go=""${path.length ? '' : ' aria-current="page"'}>Overview</button>`]
      .concat(
        path.map(
          (id, i) =>
            `<span class="sep">${ic('chev')}</span><button data-go="${esc(id)}"${i === path.length - 1 ? ' aria-current="page"' : ''}>${esc(N.get(id).title)}</button>`,
        ),
      )
      .join('')
    crumbs.querySelector('[aria-current]')?.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
    })

    const fn = st.focus && N.get(st.focus)

    $('ptitle').innerHTML = fn
      ? `<span>${esc(fn.title)}</span><span class="chip k-${esc(fn.kind)}"><i class="dot"></i>${kindName(fn)}</span>`
      : `<span>Architecture map</span>`
    $('psum').textContent = fn ? fn.summary || '' : D.summary || 'Click a card to zoom in.'
    $('back').disabled = !st.focus

    // sidebar
    for (const b of document.querySelectorAll('[data-side]')) {
      b.setAttribute('aria-selected', String(b.dataset.side === st.side))
    }

    pexplore.hidden = st.side !== 'explore'
    pjourneys.hidden = st.side !== 'journeys'
    pexplore.innerHTML = treeHtml()
    pjourneys.innerHTML = journeysHtml()
    ;(st.side === 'explore' ? pexplore : pjourneys)
      .querySelector('[aria-current]')
      ?.scrollIntoView({ block: 'nearest' })

    // floating controls
    const j = st.journey

    $('stepbar').hidden = !j
    $('hint').hidden = !!j || !!(st.focus && isLeaf(st.focus))

    if (j) {
      const stop = activeStop()
      const caption = $('stepcaption')
      const label = `Step ${stop.step + 1} of ${j.steps.length} - ${j.title}`

      $('prev').disabled = !forwardHistory.length && stop.step === 0
      $('next').disabled = nextJourneyStop() < 0

      if (caption.textContent !== label) {
        caption.textContent = label
      }

      $('steptitle').textContent = j.title
      $('stepnote').textContent = stepLabel(activeStep())
    } else {
      $('stepdetails').open = false
    }

    paintZoom()

    if (sel && !had.isConnected) {
      const pane = st.side === 'explore' ? pexplore : pjourneys
      const to =
        document.querySelector(sel) ||
        (inCrumbs ? crumbs.querySelector('[aria-current]') : null) ||
        pane.querySelector('[aria-current]') ||
        pane.querySelector('button')

      to?.focus()
    }
  }

  // ── quick jump (/) ────────────────────────────────────────
  const findDlg = $('find'),
    findIn = $('findq'),
    hits = $('hits')
  let hitIds = [],
    hitIdx = 0

  const paintHits = () => {
    const q = findIn.value.trim().toLowerCase()

    const rank = n => {
      const t = n.title.toLowerCase()

      if (!q) {
        return 3
      }

      return t.startsWith(q)
        ? 0
        : t.includes(q)
          ? 1
          : n.id.toLowerCase().includes(q)
            ? 2
            : (n.summary || '').toLowerCase().includes(q)
              ? 3
              : -1
    }

    const found = [...N.values()]
      .map(n => [rank(n), n])
      .filter(([r]) => r >= 0)
      .sort((a, b) => a[0] - b[0] || depth(a[1].id) - depth(b[1].id))
      .slice(0, 50)
      .map(([, n]) => n)

    hitIds = found.map(n => n.id)
    hitIdx = Math.min(hitIdx, Math.max(hitIds.length - 1, 0))
    hits.innerHTML =
      found
        .map(
          (n, i) =>
            `<li><button data-hit="${esc(n.id)}" role="option" aria-selected="${i === hitIdx}" class="k-${esc(n.kind)}"><i class="dot"></i><span>${esc(n.title)}<span class="k">${kindName(n)}</span></span><small>${chain(
              n.id,
            )
              .map(x => esc(N.get(x).title))
              .join(' › ')}${n.summary ? ` — ${esc(n.summary)}` : ''}</small></button></li>`,
        )
        .join('') || '<li class="empty">No match</li>'
  }

  const openFind = () => {
    findIn.value = ''
    hitIdx = 0
    paintHits()
    findDlg.showModal()
    findIn.focus()
  }

  const pickHit = id => {
    findDlg.close()

    if (id) {
      go(id)
    }
  }

  findIn.addEventListener('input', () => {
    hitIdx = 0
    paintHits()
  })

  findIn.addEventListener('keydown', ev => {
    if ((ev.key === 'ArrowDown' || ev.key === 'ArrowUp') && hitIds.length) {
      ev.preventDefault()
      hitIdx = (hitIdx + (ev.key === 'ArrowDown' ? 1 : -1) + hitIds.length) % hitIds.length
      paintHits()
      hits.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
    }

    if (ev.key === 'Enter') {
      ev.preventDefault()
      pickHit(hitIds[hitIdx])
    }
  })

  // ── events ────────────────────────────────────────────────
  document.addEventListener('click', ev => {
    // backdrop
    if (ev.target === findDlg) {
      return findDlg.close()
    }

    const t = ev.target.closest('button')

    if (!t || t.disabled) {
      return
    }

    if (t.id === 'findbtn') {
      return openFind()
    }

    if (t.id === 'back') {
      return st.focus && go(N.get(st.focus).parent)
    }

    if (t.id === 'zin') {
      return stepZoom(1)
    }

    if (t.id === 'zout') {
      return stepZoom(-1)
    }

    if (t.id === 'zreset') {
      return setZoom(1)
    }

    if (t.id === 'zfit') {
      return fitZoom()
    }

    if (t.dataset.side) {
      st.side = t.dataset.side
      saveView()
      return paintChrome()
    }

    if (t.dataset.hit) {
      return pickHit(t.dataset.hit)
    }

    if (t.classList.contains('box')) {
      return go(t.dataset.id)
    }

    if (t.dataset.go !== undefined) {
      return go(t.dataset.go || null)
    }

    if (t.dataset.journey) {
      return startJourney(t.dataset.journey, +(t.dataset.step || 0))
    }

    if (t.dataset.step !== undefined && st.journey) {
      return goStep(+t.dataset.step)
    }

    if (t.id === 'copy') {
      const txt = current.querySelector('pre')?.textContent || ''

      const done = ok => {
        t.textContent = ok ? 'Copied' : 'Copy failed'
      }

      try {
        navigator.clipboard.writeText(txt).then(
          () => done(true),
          () => done(false),
        )
      } catch {
        done(false)
      }

      setTimeout(() => {
        t.textContent = 'Copy'
      }, 1600)
      return
    }

    if (t.id === 'jclose') {
      return endJourney()
    }

    if (t.id === 'prev') {
      return backStep()
    }

    if (t.id === 'next') {
      return forward()
    }
  })

  document.addEventListener('keydown', ev => {
    if (!stage.getClientRects().length) {
      return
    }

    if (ev.target.closest && ev.target.closest('input,textarea')) {
      return
    }

    if (findDlg.open) {
      return
    }

    if (ev.metaKey || ev.ctrlKey || ev.altKey) {
      return
    }

    if (ev.key === 'Escape' && $('stepdetails').open) {
      ev.preventDefault()
      $('stepdetails').open = false
      $('stepdetails').querySelector('summary').focus()
      return
    }

    if (ev.key === '/') {
      ev.preventDefault()
      openFind()
      return
    }

    if (ev.key === '+' || ev.key === '=') {
      return stepZoom(1)
    }

    if (ev.key === '-') {
      return stepZoom(-1)
    }

    if (ev.key === '0') {
      return setZoom(1)
    }

    if (ev.key === 'f') {
      return fitZoom()
    }

    if (st.journey && (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft')) {
      ev.preventDefault()
      if (ev.key === 'ArrowRight') {
        forward()
      } else {
        backStep()
      }
      return
    }

    if ((ev.key === 'Escape' || ev.key === 'Backspace') && st.focus) {
      ev.preventDefault()
      go(N.get(st.focus).parent)
    }
  })

  // hover or keyboard focus on a card lights up its wires
  const onPoint = ev => {
    const b = ev.target.closest && ev.target.closest('.box')

    light(b && current && current.contains(b) ? b.dataset.id : null)
  }

  stage.addEventListener('mouseover', ev => HOVER.matches && onPoint(ev))
  stage.addEventListener('mouseleave', () => light(null))
  stage.addEventListener('focusin', onPoint)
  stage.addEventListener('focusout', ev => stage.contains(ev.relatedTarget) || light(null))

  // drag the empty canvas to pan at any zoom
  let pan = null

  stage.addEventListener('mousedown', ev => {
    if (ev.button !== 0 || !current || !current.classList.contains('pan') || !current.contains(ev.target)) {
      return
    }

    if (ev.target.closest('button, a, input, .elabel')) {
      return
    }

    pan = {
      x: ev.clientX,
      y: ev.clientY,
      lastX: ev.clientX,
      lastY: ev.clientY,
      l: current.scrollLeft,
      t: current.scrollTop,
      el: current,
    }

    current.classList.add('panning')
    ev.preventDefault() // no text selection while dragging
  })

  addEventListener('mousemove', ev => {
    if (!pan) {
      return
    }

    if (!hasRenderedSize(pan.el) && pan.el.clientWidth && pan.el.clientHeight) {
      render(pan.el, true)
    }

    pan.lastX = ev.clientX
    pan.lastY = ev.clientY
    pan.el.scrollLeft = pan.l - (ev.clientX - pan.x)
    pan.el.scrollTop = pan.t - (ev.clientY - pan.y)
    rememberPan(pan.el)
  })

  const endPan = () => {
    if (!pan) {
      return
    }

    pan.el.classList.remove('panning')
    pan = null
  }

  addEventListener('mouseup', endPan)
  addEventListener('blur', endPan)

  // pinch / ctrl+wheel zooms the canvas
  stage.addEventListener(
    'wheel',
    ev => {
      if (!ev.ctrlKey || (st.focus && isLeaf(st.focus))) {
        return
      }

      ev.preventDefault()
      setZoom(st.z * (ev.deltaY < 0 ? 1.08 : 1 / 1.08))
    },
    { passive: false },
  )

  addEventListener('hashchange', () => {
    const prev = st.focus
    const prevStep = activeStep()

    readHash()
    show(prev, st.journey ? prevStep : undefined)
  })

  let rt = 0

  const ro = new ResizeObserver(() => {
    clearTimeout(rt)

    if (!stage.getClientRects().length) {
      finishTransition?.()
      findDlg.close()
      return
    }

    rt = setTimeout(() => {
      if (current) {
        if (finishTransition && hasRenderedSize(current)) {
          return
        }

        finishTransition?.()
        render(current, true)
      }

      paintZoom()
    }, 80)
  })

  ro.observe(stage)

  readHash()

  if (history.state) {
    restoreJourneyHistory()
    history.replaceState(journeyHistoryState(), '')
  }

  show(null)
}
