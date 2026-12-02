import assert from 'node:assert/strict'

/**
 * Render check for the browser half. The real client loads `client.js` through
 * DSH's module loader, which supplies React and the slot services; this harness
 * supplies the same shape so a render-time mistake fails `npm test` instead of
 * blanking the row's Configure page.
 */

function createFakeReact() {
  const createElement = (type, props, ...children) => ({ type, props: props ?? {}, children })
  return {
    createElement,
    useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
    useEffect: () => {},
    useRef: (initial) => ({ current: initial }),
  }
}

function collectInputs(node, out) {
  if (node === null || node === undefined || node === false) return
  if (Array.isArray(node)) {
    for (const child of node) collectInputs(child, out)
    return
  }
  if (typeof node !== 'object') return
  if (node.type === 'input') out.push(node.props)
  if (typeof node.type === 'function') {
    collectInputs(node.type(node.props ?? {}), out)
    return
  }
  collectInputs(node.children, out)
}

function collectText(node, out) {
  if (node === null || node === undefined || node === false) return
  if (typeof node === 'string' || typeof node === 'number') {
    out.push(String(node))
    return
  }
  if (Array.isArray(node)) {
    for (const child of node) collectText(child, out)
    return
  }
  // A function component is not rendered by the fake createElement; invoke it here.
  if (typeof node.type === 'function') {
    collectText(node.type(node.props ?? {}), out)
    return
  }
  collectText(node.children, out)
}

let loaded
globalThis.window = {
  __ModuleLoader__: {
    load: (config) => {
      loaded = config
    },
  },
}

await import(new URL('../client.js', import.meta.url).href)

assert.ok(loaded, 'client.js registers a module')
assert.equal(loaded.id, 'dsh-fs-search-timeout')

const React = createFakeReact()
const module = loaded.factory((specifier) => {
  if (specifier === 'react') return React
  throw new Error('unexpected require: ' + specifier)
})
assert.deepEqual(module.inject, ['slots', 'configForms'])

// The slot system hands the page component the owner props plus the injected context.
let registration
const ctx = {
  configForms: {
    get: () => ({
      getSnapshot: () => ({ value: { enabled: true, timeoutMs: 5000, perToolTimeoutMs: { glob: 3000 }, tools: ['glob', 'grep'], notice: '' } }),
      subscribe: () => () => {},
      set: async () => {},
    }),
  },
  slots: {
    inject: (_name, register) => register(),
    register: (options, component) => {
      registration = { options, component }
    },
  },
}
module.apply(ctx)

assert.ok(registration, 'registers into plugins.row.config')
assert.equal(registration.options.name, 'plugins.row.config')
assert.equal(registration.options.key, 'dsh-fs-search-timeout#fs-search-timeout')

const snapshot = { value: { enabled: true, timeoutMs: 5000, perToolTimeoutMs: { glob: 3000 }, tools: ['glob', 'grep'], notice: '' } }

// The row page asks for `page` and supplies the owner form; the summary view stays one line.
for (const view of ['page', 'summary']) {
  const tree = registration.component({ view, form: { state: snapshot, mutate: async () => {} }, ctx })
  const text = []
  collectText(tree, text)
  assert.ok(text.join(' ').length > 0, `${view} view renders text`)
  if (view === 'page') {
    const joined = text.join(' ')
    assert.match(joined, /glob/)
    assert.match(joined, /grep/)
    const inputs = []
    collectInputs(tree, inputs)
    const timeout = inputs.find((props) => props.id === 'fst-timeoutMs')
    assert.equal(timeout?.value, '5000', 'timeout field is seeded from the Host value')
    const budgets = inputs.filter((props) => String(props.className || '').includes('fst-budget-input'))
    assert.equal(budgets.length, 1, 'only a switched-on tool shows a budget input')
    assert.equal(budgets[0].value, '3000', 'a per-tool budget seeds its own row')
    const globSwitch = inputs.find((props) => props.id === 'fst-budget-glob')
    const grepSwitch = inputs.find((props) => props.id === 'fst-budget-grep')
    assert.equal(globSwitch?.checked, true, 'a tool with an override starts switched on')
    assert.equal(grepSwitch?.checked, false, 'a tool without an override starts switched off')
    assert.ok(inputs.some((props) => props.type === 'checkbox' && props.checked === true), 'a watched tool renders as a checked checkbox')
  }
}

// A missing settings service must render the unavailable line, never throw.
{
  const bare = { ctx: { configForms: { get: () => undefined }, slots: {} } }
  const tree = registration.component({ view: 'page', ...bare })
  const text = []
  collectText(tree, text)
  assert.ok(text.length > 0)
}

console.log('fs-search-timeout client: 5 render checks passed')
