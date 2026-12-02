import assert from 'node:assert/strict'
import { apply, normalizeSettings, timeoutResult } from '../dist/index.js'

/**
 * Drive `apply` with a captured `tools/execute` listener.
 *
 * @param {unknown} config - the plugin row's config.
 * @returns {object} `dispatch` is the registered waterfall listener (or undefined).
 */
function harness(config) {
  let listener
  const ctx = {
    on(event, fn) {
      assert.equal(event, 'tools/execute')
      listener = fn
      return () => {}
    },
  }
  apply(ctx, config)
  return {
    get dispatch() {
      return listener
    },
  }
}

/** A tool that ignores time entirely and settles on its own after `delayMs`. */
function slowTool(delayMs) {
  return async () => {
    await new Promise((resolve) => setTimeout(resolve, delayMs))
    return { content: [{ type: 'text', text: 'done' }], isError: false }
  }
}

/** A tool that honours the signal like ripgrep does: it settles only once aborted. */
function hangingTool() {
  return async (exec) => {
    await new Promise((resolve) => {
      if (exec.signal.aborted) return resolve()
      exec.signal.addEventListener('abort', () => resolve(), { once: true })
    })
    return { content: [{ type: 'text', text: 'aborted' }], isError: true }
  }
}

let checks = 0

try {
  // 1. A broad search is cancelled at the budget and explained.
  {
    const { dispatch } = harness({ timeoutMs: 80, tools: ['grep'] })
    const started = Date.now()
    const exec = { name: 'grep', arguments: { path: 'D:\\project', pattern: 'foo', include: '*.ts' }, signal: new AbortController().signal }
    const result = await dispatch(exec, () => hangingTool(true)(exec))
    const elapsed = Date.now() - started
    assert.equal(result.isError, true)
    assert.match(result.content[0].text, /grep exceeded its 80ms budget/)
    assert.match(result.content[0].text, /path: D:\\project; pattern: foo; include: \*\.ts/)
    assert.match(result.content[0].text, /Retrying it unchanged will time out again/)
    assert.equal(result.error.info.code, 'SEARCH_TIMEOUT')
    assert.ok(elapsed >= 60 && elapsed < 1000, `cancelled in ${elapsed}ms`)
    assert.equal(exec.signal.aborted, false, 'caller signal restored')
    checks += 1
  }

  // 2. A search inside budget passes through untouched.
  {
    const { dispatch } = harness({ timeoutMs: 500, tools: ['grep'] })
    const exec = { name: 'grep', arguments: {}, signal: new AbortController().signal }
    const result = await dispatch(exec, async () => ({ content: [{ type: 'text', text: 'ok' }], isError: false }))
    assert.deepEqual(result, { content: [{ type: 'text', text: 'ok' }], isError: false })
    checks += 1
  }

  // 3. Tools outside the configured list are never timed.
  {
    const { dispatch } = harness({ timeoutMs: 50, tools: ['grep'] })
    const exec = { name: 'read', arguments: {}, signal: new AbortController().signal }
    const result = await dispatch(exec, () => slowTool(200)())
    assert.equal(result.content[0].text, 'done')
    checks += 1
  }

  // 4. A caller-side cancel keeps its own result; it is not reported as a budget timeout.
  {
    const { dispatch } = harness({ timeoutMs: 500, tools: ['grep'] })
    const caller = new AbortController()
    const exec = { name: 'grep', arguments: {}, signal: caller.signal }
    const pending = dispatch(exec, () => hangingTool(true)(exec))
    caller.abort(new Error('user stopped the turn'))
    const result = await pending
    assert.equal(result.isError, true)
    assert.equal(result.error, undefined)
    assert.equal(result.content[0].text, 'aborted')
    checks += 1
  }

  // 5. A throwing tool that already settled is not rewritten when the budget was not reached.
  {
    const { dispatch } = harness({ timeoutMs: 500, tools: ['grep'] })
    const exec = { name: 'grep', arguments: {}, signal: new AbortController().signal }
    await assert.rejects(
      () => dispatch(exec, async () => {
        throw new Error('boom')
      }),
      /boom/,
    )
    checks += 1
  }

  // 6. A disabled row still registers, so switching it on from the page needs no reload.
  {
    const { dispatch } = harness({ enabled: false })
    assert.equal(typeof dispatch, 'function')
    checks += 1
  }

  // 7. Config: schema defaults, per-tool budgets, volatile refs, malformed values.
  {
    const defaults = normalizeSettings(undefined)
    assert.equal(defaults.enabled, true)
    assert.deepEqual([...defaults.limits], [['glob', 8000], ['grep', 8000]])
    assert.equal(defaults.notice, '')

    const perTool = normalizeSettings({ timeoutMs: 8000, perToolTimeoutMs: { glob: 3000 } })
    assert.equal(perTool.limits.get('glob'), 3000)
    assert.equal(perTool.limits.get('grep'), 8000, 'a tool without its own budget follows timeoutMs')

    const dynamic = normalizeSettings({ tools: ['grep', 'ops_grep'], perToolTimeoutMs: { ops_grep: 4000 } })
    assert.deepEqual([...dynamic.limits], [['grep', 8000], ['ops_grep', 4000]], 'a tool added to the list can carry its own budget')

    const narrowed = normalizeSettings({ tools: ['grep'] })
    assert.deepEqual([...narrowed.limits], [['grep', 8000]])

    const volatile = normalizeSettings({ timeoutMs: { get: () => 5000 } })
    assert.equal(volatile.limits.get('grep'), 5000, 'volatile ref unwrapped')

    const malformed = normalizeSettings({ timeoutMs: 'fast' })
    assert.equal(malformed.limits.get('grep'), 8000, 'invalid row falls back to schema defaults')

    const custom = normalizeSettings({ notice: '  Use codegraph.  ' })
    assert.equal(custom.notice, 'Use codegraph.')
    checks += 1
  }

  // 8. A custom notice replaces the built-in guidance.
  {
    const { dispatch } = harness({ timeoutMs: 60, tools: ['glob'], notice: 'Ask the user for the directory.' })
    const exec = { name: 'glob', arguments: { pattern: '**/*.go' }, signal: new AbortController().signal }
    const result = await dispatch(exec, () => hangingTool(true)(exec))
    assert.match(result.content[0].text, /Ask the user for the directory\./)
    assert.doesNotMatch(result.content[0].text, /Retrying it unchanged/)
    checks += 1
  }

  // 9. Result shape stays a single text block.
  {
    const result = timeoutResult('glob', 1000, { path: 'D:\\project' }, '')
    assert.equal(result.content.length, 1)
    assert.equal(result.content[0].type, 'text')
    checks += 1
  }

  // 10. `enabled: false` passes every call straight through.
  {
    const { dispatch } = harness({ enabled: false })
    const exec = { name: 'grep', arguments: {}, signal: new AbortController().signal }
    const result = await dispatch(exec, () => slowTool(50)())
    assert.equal(result.content[0].text, 'done')
    checks += 1
  }

  console.log(`fs-search-timeout: ${checks} checks passed`)
} catch (error) {
  console.error(error)
  process.exitCode = 1
}
