/**
 * Browser half of dsh-fs-search-timeout: the row's configuration form on the
 * Plugins page. Values are read from and written to the Host settings service
 * through `ctx.configForms`; the Host half re-reads the volatile Config on every
 * tool dispatch, so a saved change applies without a reload.
 *
 * Loaded by the DSH client module loader, not by Node.
 */
window.__ModuleLoader__.load({
  id: 'dsh-fs-search-timeout',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')
    const PKG = 'dsh-fs-search-timeout'
    const ENTRY = 'fs-search-timeout'
    const ROW_KEY = PKG + '#' + ENTRY
    const STYLE_ID = 'dsh-fs-search-timeout-styles'

    const en = {
      title: 'Search time budget',
      sub: 'Cancel glob / grep after the budget and ask the model for a narrower call',
      enabled: 'Time searches at all',
      timeoutMs: 'Budget (ms, shared)',
      tools: 'Tools to watch',
      builtinTools: 'Built into DSH',
      extraTools: 'Other tools',
      addTool: 'Tool name',
      add: 'Add',
      removeTool: 'Remove',
      budgets: 'Budget per tool (ms)',
      sharedHint: 'Uses the shared budget',
      noTools: 'No watched tool',
      notice: 'Reminder for the model (empty = built-in)',
      save: 'Save',
      saving: 'Saving…',
      saved: 'Saved',
      reset: 'Defaults',
      loading: 'Loading…',
      unavailable: 'Configuration is not writable in this deployment.',
      failed: 'Save failed',
      summary: 'Cancel a search that runs over the budget and tell the model how to narrow it.',
    }
    const zh = {
      title: '搜索时间预算',
      sub: 'glob / grep 超过预算即取消，并提示模型换更窄的搜法',
      enabled: '启用时间限制',
      timeoutMs: '预算（毫秒，共用）',
      tools: '受管工具',
      builtinTools: '内置工具',
      extraTools: '其它工具',
      addTool: '工具名',
      add: '添加',
      removeTool: '移除',
      budgets: '各工具预算（毫秒）',
      sharedHint: '用共用预算',
      noTools: '没有受管工具',
      notice: '给模型的提示语（留空用内置那段）',
      save: '保存',
      saving: '保存中…',
      saved: '已保存',
      reset: '恢复默认',
      loading: '载入中…',
      unavailable: '当前部署不允许改这项配置。',
      failed: '保存失败',
      summary: '搜索超过预算就取消，并提示模型收窄条件。',
    }
    const BUILTIN_TOOLS = ['glob', 'grep']
    const DEFAULTS = {
      enabled: true,
      timeoutMs: 8000,
      budgets: {},
      tools: [...BUILTIN_TOOLS],
      notice: '',
    }
    const NUMERIC = ['timeoutMs']
    const TEXT = ['notice']
    const dict = () => {
      const lang = String((typeof navigator !== 'undefined' && navigator.language) || 'en').toLowerCase()
      return lang.startsWith('zh') ? zh : en
    }

    const CSS = `
.fst-form { display: flex; flex-direction: column; gap: 10px; padding: 12px 0; }
.fst-field { display: flex; flex-direction: column; gap: 6px; }
.fst-field label { font-size: 13px; color: var(--dsw-alias-label-secondary); }
.fst-input { height: 34px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary); border-radius: 8px; padding: 0 12px; font-size: 13px; outline: none; }
.fst-input:focus { border-color: var(--dsw-alias-brand-primary); }
.fst-check { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--dsw-alias-label-primary); }
.fst-checks { display: flex; flex-wrap: wrap; gap: 16px; padding: 2px 0; }
.fst-chips { display: flex; flex-wrap: wrap; gap: 8px; padding-top: 4px; }
.fst-chip { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; padding: 2px 4px 2px 10px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); }
.fst-chip-x { appearance: none; border: 0; background: transparent; color: var(--dsw-alias-label-tertiary); cursor: pointer; font-size: 13px; line-height: 1; padding: 0 4px; }
.fst-chip-x:hover:not(:disabled) { color: var(--dsw-alias-state-error-primary); }
.fst-add { display: flex; align-items: center; gap: 8px; padding-top: 4px; }
.fst-add .fst-input { flex: 1; }
.fst-budget-row { display: flex; align-items: center; gap: 10px; }
.fst-budget-name { font-size: 13px; color: var(--dsw-alias-label-primary); }
.fst-budget-input { width: 130px; }
.fst-budget-hint { font-size: 12px; color: var(--dsw-alias-label-tertiary); }
.fst-actions { display: flex; align-items: center; gap: 12px; padding-top: 4px; }
.fst-btn { appearance: none; font: inherit; cursor: pointer; border: 0; border-radius: 8px; padding: 6px 16px; font-size: 13px; font-weight: 500; background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary-inverted, var(--dsw-alias-bg-layer-3)); }
.fst-btn:disabled { opacity: 0.5; cursor: default; }
.fst-status { font-size: 12px; color: var(--dsw-alias-label-tertiary); }
.fst-status-error { color: var(--dsw-alias-state-error-primary); }
`

    if (typeof document !== 'undefined' && !document.getElementById(STYLE_ID)) {
      const style = document.createElement('style')
      style.id = STYLE_ID
      style.setAttribute('data-dsh-plugin', PKG)
      style.textContent = CSS
      document.head.appendChild(style)
    }

    function snapshotValues(snap) {
      if (!snap || typeof snap !== 'object') return null
      if (snap.status === 'loading' || snap.status === 'unavailable') return null
      const value = snap.value !== undefined ? snap.value : snap.values !== undefined ? snap.values : snap
      return value && typeof value === 'object' ? value : null
    }

    function draftFrom(value) {
      const next = { ...DEFAULTS, tools: [...DEFAULTS.tools], budgets: {} }
      if (!value) return next
      if (typeof value.enabled === 'boolean') next.enabled = value.enabled
      for (const key of NUMERIC) if (value[key] !== undefined && value[key] !== null) next[key] = String(value[key])
      const tools = Array.isArray(value.tools)
        ? value.tools
        : typeof value.tools === 'string' ? value.tools.split(',') : null
      if (tools) next.tools = tools.map((tool) => String(tool).trim()).filter((tool) => tool.length > 0)
      const budgets = value.perToolTimeoutMs
      if (budgets !== null && typeof budgets === 'object') {
        for (const [tool, ms] of Object.entries(budgets)) {
          const number = Number(ms)
          if (Number.isFinite(number) && number > 0) next.budgets[tool] = { on: true, value: String(Math.round(number)) }
        }
      }
      if (typeof value.notice === 'string') next.notice = value.notice
      return next
    }

    function payloadFrom(draft) {
      const payload = { enabled: draft.enabled !== false }
      for (const key of NUMERIC) {
        const number = Number(draft[key])
        payload[key] = Number.isFinite(number) && number >= 0 ? Math.round(number) : DEFAULTS[key]
      }
      const tools = (Array.isArray(draft.tools) ? draft.tools : []).filter((tool) => typeof tool === 'string' && tool.length > 0)
      payload.tools = tools.length > 0 ? tools : [...DEFAULTS.tools]
      // Only watched tools with the switch on keep a budget, so a removed or
      // switched-off tool drops its override.
      const budgets = {}
      for (const tool of payload.tools) {
        const entry = draft.budgets[tool]
        if (!entry || !entry.on) continue
        const number = Number(entry.value)
        if (Number.isFinite(number) && number > 0) budgets[tool] = Math.round(number)
      }
      payload.perToolTimeoutMs = budgets
      for (const key of TEXT) payload[key] = String(draft[key] || '')
      return payload
    }

    function Form({ ctx, view, form: ownerForm }) {
      const t = dict()
      const scopeRef = React.useRef(null)
      if (!scopeRef.current && ctx && ctx.configForms) {
        // The settings namespace is the row's local entry id; the package name and
        // the include-qualified id stay as fallbacks across DSH versions.
        for (const candidate of [ENTRY, PKG, 'include:' + ENTRY]) {
          try {
            const candidateScope = ctx.configForms.get(candidate)
            if (candidateScope) {
              scopeRef.current = candidateScope
              break
            }
          } catch (error) {
            scopeRef.current = null
          }
        }
      }
      const scope = scopeRef.current
      const seeded = ownerForm && ownerForm.state && ownerForm.state.value ? ownerForm.state.value : null
      const [draft, setDraft] = React.useState(() => draftFrom(seeded))
      const [status, setStatus] = React.useState('loading')
      const [message, setMessage] = React.useState('')
      const [saving, setSaving] = React.useState(false)
      const [newTool, setNewTool] = React.useState('')

      React.useEffect(() => {
        if (!scope) {
          setStatus(seeded ? 'ready' : 'unavailable')
          return undefined
        }
        let cancelled = false
        const sync = (snap) => {
          const value = snapshotValues(snap)
          if (!value) return
          if (!cancelled) {
            setDraft(draftFrom(value))
            setStatus('ready')
          }
        }
        try {
          if (typeof scope.getSnapshot === 'function') sync(scope.getSnapshot())
          else if (typeof scope.get === 'function') {
            Promise.resolve(scope.get()).then(sync).catch(() => {
              if (!cancelled) setStatus('unavailable')
            })
          } else setStatus('unavailable')
        } catch (error) {
          setStatus('unavailable')
        }
        const unsubscribe = typeof scope.subscribe === 'function'
          ? scope.subscribe(() => {
              if (cancelled || typeof scope.getSnapshot !== 'function') return
              try {
                sync(scope.getSnapshot())
              } catch (error) {
                // A stale snapshot keeps the last good draft.
              }
            })
          : null
        return () => {
          cancelled = true
          if (typeof unsubscribe === 'function') unsubscribe()
        }
      }, [scope])

      if (view === 'summary') {
        return React.createElement('div', { style: { fontSize: 13, color: 'var(--dsw-alias-label-secondary)' } }, t.summary)
      }

      const field = (key, label, control) =>
        React.createElement('div', { className: 'fst-field', key }, React.createElement('label', { htmlFor: 'fst-' + key }, label), control)
      const input = (key, type) =>
        React.createElement('input', {
          id: 'fst-' + key,
          className: 'fst-input',
          type,
          value: draft[key],
          disabled: status !== 'ready' || saving,
          onChange: (event) => setDraft((previous) => ({ ...previous, [key]: event.target.value })),
        })

      const locked = status !== 'ready' || saving
      const toggleBuiltin = (tool) => setDraft((previous) => ({
        ...previous,
        tools: previous.tools.includes(tool) ? previous.tools.filter((entry) => entry !== tool) : [...previous.tools, tool],
      }))
      const removeTool = (tool) => setDraft((previous) => ({ ...previous, tools: previous.tools.filter((entry) => entry !== tool) }))
      const commitNewTool = () => {
        const name = newTool.trim()
        if (name.length === 0) return
        setDraft((previous) => (previous.tools.includes(name) ? previous : { ...previous, tools: [...previous.tools, name] }))
        setNewTool('')
      }
      const extraTools = draft.tools.filter((tool) => !BUILTIN_TOOLS.includes(tool))

      const toolsField = React.createElement('div', { className: 'fst-field', key: 'tools' },
        React.createElement('label', null, t.tools),
        React.createElement('div', { className: 'fst-checks' }, BUILTIN_TOOLS.map((tool) =>
          React.createElement('label', { key: tool, className: 'fst-check' },
            React.createElement('input', {
              type: 'checkbox',
              checked: draft.tools.includes(tool),
              disabled: locked,
              onChange: () => toggleBuiltin(tool),
            }),
            tool))),
        extraTools.length > 0 && React.createElement('div', { className: 'fst-chips' }, extraTools.map((tool) =>
          React.createElement('span', { key: tool, className: 'fst-chip' }, tool,
            React.createElement('button', {
              type: 'button',
              className: 'fst-chip-x',
              title: t.removeTool,
              'aria-label': t.removeTool + ' ' + tool,
              disabled: locked,
              onClick: () => removeTool(tool),
            }, '×')))),
        React.createElement('div', { className: 'fst-add' },
          React.createElement('input', {
            className: 'fst-input',
            placeholder: t.addTool,
            value: newTool,
            disabled: locked,
            onChange: (event) => setNewTool(event.target.value),
            onKeyDown: (event) => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              commitNewTool()
            },
          }),
          React.createElement('button', {
            className: 'fst-btn',
            type: 'button',
            disabled: locked || newTool.trim().length === 0,
            onClick: commitNewTool,
          }, t.add)),
      )

      const budgetOf = (tool) => draft.budgets[tool] ?? { on: false, value: '' }
      const toggleBudget = (tool, on) => setDraft((previous) => {
        const current = previous.budgets[tool] ?? { on: false, value: '' }
        const fallback = String(previous.timeoutMs || DEFAULTS.timeoutMs)
        return {
          ...previous,
          budgets: {
            ...previous.budgets,
            [tool]: { on, value: on ? current.value || fallback : current.value },
          },
        }
      })
      const setBudget = (tool, value) => setDraft((previous) => ({
        ...previous,
        budgets: { ...previous.budgets, [tool]: { on: true, value } },
      }))

      const budgetsField = React.createElement('div', { className: 'fst-field', key: 'budgets' },
        React.createElement('label', null, t.budgets),
        draft.tools.length === 0
          ? React.createElement('span', { className: 'fst-status' }, t.noTools)
          : draft.tools.map((tool) => {
            const budget = budgetOf(tool)
            const inputId = 'fst-budget-' + tool
            return React.createElement('div', { className: 'fst-budget-row', key: tool },
              React.createElement('label', { className: 'fst-check', htmlFor: inputId },
                React.createElement('input', {
                  id: inputId,
                  type: 'checkbox',
                  checked: budget.on,
                  disabled: locked,
                  onChange: (event) => toggleBudget(tool, event.target.checked),
                }),
                tool),
              budget.on
                ? React.createElement('input', {
                    className: 'fst-input fst-budget-input',
                    type: 'number',
                    min: 1,
                    value: budget.value,
                    placeholder: String(draft.timeoutMs || DEFAULTS.timeoutMs),
                    disabled: locked,
                    onChange: (event) => setBudget(tool, event.target.value),
                  })
                : React.createElement('span', { className: 'fst-budget-hint' }, t.sharedHint),
            )
          }),
      )

      async function save() {
        if (!scope) {
          setMessage(t.unavailable)
          return
        }
        setSaving(true)
        setMessage('')
        const payload = payloadFrom(draft)
        const failures = []
        for (const [key, value] of Object.entries(payload)) {
          try {
            if (typeof scope.set === 'function') await scope.set(key, value)
          } catch (error) {
            failures.push(key + ': ' + ((error && error.message) || String(error)))
          }
        }
        setSaving(false)
        if (failures.length > 0) {
          setMessage(t.failed + ' — ' + failures.join('; '))
          return
        }
        setDraft(draftFrom(payload))
        setMessage(t.saved)
      }

      return React.createElement('div', { className: 'fst-form' },
        React.createElement('div', { className: 'fst-check' },
          React.createElement('input', {
            id: 'fst-enabled',
            type: 'checkbox',
            checked: draft.enabled !== false,
            disabled: status !== 'ready' || saving,
            onChange: (event) => setDraft((previous) => ({ ...previous, enabled: event.target.checked })),
          }),
          React.createElement('label', { htmlFor: 'fst-enabled' }, t.enabled),
        ),
        field('timeoutMs', t.timeoutMs, input('timeoutMs', 'number')),
        toolsField,
        budgetsField,
        field('notice', t.notice, input('notice', 'text')),
        React.createElement('div', { className: 'fst-actions' },
          React.createElement('button', { className: 'fst-btn', type: 'button', disabled: status !== 'ready' || saving || !scope, onClick: save },
            saving ? t.saving : t.save),
          React.createElement('span', { className: message.startsWith(t.failed) ? 'fst-status fst-status-error' : 'fst-status', role: 'status', 'aria-live': 'polite' },
            status === 'loading' ? t.loading : status === 'unavailable' ? t.unavailable : message),
        ),
      )
    }

    exports.inject = ['slots', 'configForms']
    exports.apply = function apply(ctx) {
      function registerSlotWhenReady(name, register) {
        if (!ctx.slots) return
        if (typeof ctx.slots.inject === 'function') {
          try {
            ctx.slots.inject(name, () => register())
            return
          } catch (error) {
            console.warn('[' + PKG + '] slot inject failed for ' + name + ':', error)
          }
        }
        if (typeof ctx.slots.register === 'function') {
          try {
            register()
          } catch (error) {
            console.warn('[' + PKG + '] slot register failed for ' + name + ':', error)
          }
        }
      }

      registerSlotWhenReady('plugins.row.config', () =>
        ctx.slots.register(
          { name: 'plugins.row.config', key: ROW_KEY, order: 10, inject: () => ({ ctx }) },
          (props) => React.createElement(Form, { ...props, ctx: (props && props.ctx) || ctx }),
        ),
      )
    }

    return module.exports
  },
})
