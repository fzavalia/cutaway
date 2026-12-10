// Validates a normalized design (see load.mjs). Errors and warnings name the file they come from.
const KINDS = [
  'actor',
  'system',
  'component',
  'ui',
  'endpoint',
  'workflow',
  'store',
  'table',
  'queue',
  'daml-package',
  'template',
  'external',
]
const REL_KINDS = ['calls', 'reads', 'writes', 'emits', 'triggers', 'uses', 'interacts']
const NEEDS_CODE = ['endpoint', 'workflow', 'ui', 'template']
const MAX_CHILDREN = 12
const MAX_STEPS = 9

const isObj = v => v && typeof v === 'object' && !Array.isArray(v)

export function validate(design, loc) {
  const errors = []
  const warnings = []
  const nodeFile = id => loc?.nodes?.get(id) ?? loc?.app ?? ''
  const at = (file, msg) => (file ? `${file}: ${msg}` : msg)
  const nodes = new Map() // full id → { node, parent }

  if (!design.title) {
    errors.push(at(loc?.app, 'missing title'))
  }

  if (!design.summary) {
    warnings.push(at(loc?.app, 'missing summary (one line about the app)'))
  }

  if (!design.nodes?.length) {
    errors.push(at(loc?.app, 'the design has no nodes'))
  }

  const walk = (list, parent) => {
    if (list.length > MAX_CHILDREN) {
      const where = parent ? nodeFile(parent) : loc?.app

      warnings.push(
        at(
          where,
          `${parent ?? 'the overview'} has ${list.length} children; more than ${MAX_CHILDREN} gets cramped, group them under new nodes`,
        ),
      )
    }

    for (const n of list) {
      const fullId = parent ? `${parent}.${n.id}` : n.id
      const f = nodeFile(fullId)

      if (!/^[a-zA-Z][a-zA-Z0-9]*$/.test(n.id)) {
        errors.push(at(f, `id "${n.id}" must be camelCase letters/digits (it becomes the file name and the URL #hash)`))
        continue
      }

      if (!parent && n.id === 'journey') {
        errors.push(at(f, 'top-level id "journey" is reserved for journey links'))
      }

      nodes.set(fullId, {
        n,
        parent,
      })

      if (!KINDS.includes(n.kind)) {
        errors.push(at(f, `${fullId}: unknown kind "${n.kind}" (expected ${KINDS.join('|')})`))
      }

      if (!n.title) {
        errors.push(at(f, `${fullId}: missing title`))
      }

      if (!n.summary) {
        errors.push(at(f, `${fullId}: missing summary`))
      }

      if (n.status !== undefined && !['planned', 'deprecated'].includes(n.status)) {
        errors.push(at(f, `${fullId}: status must be planned|deprecated`))
      }

      const isLeaf = !n.children?.length

      if (isLeaf && NEEDS_CODE.includes(n.kind) && !n.code?.pseudo) {
        errors.push(
          at(f, `${fullId}: a leaf ${n.kind} needs pseudocode (${fullId.split('.').pop()}.pseudo next to its yaml)`),
        )
      }

      if (n.code !== undefined) {
        if (typeof n.code !== 'object' || n.code === null) {
          errors.push(at(f, `${fullId}: code must be a mapping with pseudo and/or snippet`))
        } else {
          for (const k of Object.keys(n.code)) {
            if (!['pseudo', 'snippet'].includes(k)) {
              errors.push(at(f, `${fullId}: code has unknown key "${k}"`))
            }
          }

          if (n.code.pseudo !== undefined && typeof n.code.pseudo !== 'string') {
            errors.push(at(f, `${fullId}: code.pseudo must be text`))
          }

          const sn = n.code.snippet

          if (sn !== undefined) {
            if (!isObj(sn) || typeof sn.lang !== 'string' || typeof sn.source !== 'string' || !sn.source) {
              errors.push(at(f, `${fullId}: code.snippet needs lang + source (both text)`))
            } else if (!/^[A-Za-z0-9+-]+$/.test(sn.lang)) {
              errors.push(
                at(
                  f,
                  `${fullId}: code.snippet lang "${sn.lang}" may only use letters, digits, + and - (it becomes the file extension)`,
                ),
              )
            }
          }
        }
      }

      walk(n.children ?? [], fullId)
    }
  }

  walk(design.nodes ?? [], null)

  const relKey = (a, b) => `${a} → ${b}`
  const relations = new Set()

  for (const [i, r] of (design.relations ?? []).entries()) {
    const l = loc?.relations?.[i]
    const where = `${l?.where ?? `relations[${i}]`} (${relKey(r.from, r.to)})`
    const f = l?.file ?? loc?.app

    if (!nodes.has(r.from)) {
      errors.push(at(f, `${where}: unknown "from" ${r.from}`))
    }

    if (!nodes.has(r.to)) {
      errors.push(at(f, `${where}: unknown "to" ${r.to} (use the full dotted id, e.g. wallet.gateway.rpcConnect)`))
    }

    if (r.from === r.to) {
      errors.push(at(f, `${where}: a node cannot relate to itself`))
    }

    if (!REL_KINDS.includes(r.kind)) {
      errors.push(at(f, `${where}: unknown kind "${r.kind}" (expected ${REL_KINDS.join('|')})`))
    }

    if (relations.has(relKey(r.from, r.to) + r.kind)) {
      warnings.push(at(f, `${where}: duplicate ${r.kind} relation`))
    }

    relations.add(relKey(r.from, r.to))
    relations.add(relKey(r.from, r.to) + r.kind)
  }

  const journeyIds = new Set()

  for (const j of design.journeys ?? []) {
    const f = loc?.journeys?.get(j.id) ?? loc?.app

    if (!j.id || !/^[a-zA-Z][a-zA-Z0-9]*$/.test(j.id)) {
      errors.push(at(f, `journey id "${j.id}" must be camelCase letters/digits`))
    }

    if (journeyIds.has(j.id)) {
      errors.push(at(f, `duplicate journey id: ${j.id}`))
    }

    journeyIds.add(j.id)

    if (!j.title) {
      errors.push(at(f, `journey ${j.id}: missing title`))
    }

    if (j.actor && !nodes.has(j.actor)) {
      errors.push(at(f, `journey ${j.id}: unknown actor ${j.actor}`))
    }

    if (!j.steps?.length) {
      errors.push(at(f, `journey ${j.id}: has no steps`))
    }

    if (j.steps?.length > MAX_STEPS) {
      warnings.push(
        at(
          f,
          `journey ${j.id}: ${j.steps.length} steps; keep journeys to about 6–${MAX_STEPS} and put detail at the endpoint level`,
        ),
      )
    }

    for (const [i, s] of (j.steps ?? []).entries()) {
      if (!s || typeof s !== 'object') {
        continue
      }

      const where = `journey ${j.id} step ${i + 1} (${relKey(s.from, s.to)})`

      if (!nodes.has(s.from) || !nodes.has(s.to)) {
        errors.push(at(f, `${where}: unknown ${[s.from, s.to].filter(x => !nodes.has(x)).join(', ')}`))
        continue
      }

      if (!relations.has(relKey(s.from, s.to))) {
        errors.push(
          at(
            f,
            `${where}: no matching relation declared (add { to: ${s.to}, kind: …, label: … } to relations in ${nodeFile(s.from)})`,
          ),
        )
      }

      if (s.back !== undefined && typeof s.back !== 'boolean') {
        errors.push(at(f, `${where}: back must be true or false`))
      }
    }
  }

  // Orphan check: every node must have a relation touching it or a descendant.
  const touched = new Set()

  for (const r of design.relations ?? []) {
    for (const id of [r.from, r.to]) {
      let cur = id

      while (cur && nodes.has(cur)) {
        touched.add(cur)
        cur = nodes.get(cur).parent
      }
    }
  }

  for (const id of nodes.keys()) {
    if (!touched.has(id)) {
      errors.push(at(nodeFile(id), `orphan: ${id} has no relations (nothing points to it or from it)`))
    }
  }

  return {
    errors,
    warnings,
    stats: {
      nodes: nodes.size,
      relations: design.relations?.length ?? 0,
      journeys: journeyIds.size,
    },
  }
}
