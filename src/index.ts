/**
 * DeepSeek Harness plugin: give `glob` / `grep` a wall-clock budget the user
 * sets, cancel the search when it runs out, and hand the model an error that
 * says how to narrow the next call instead of retrying the same broad one.
 *
 * The tool call is wrapped on `tools/execute`. Wrappers may replace `exec.signal`
 * for the dispatch; the capabilities already honour that signal (the search
 * tools hand it to the subprocess seam, which kills the ripgrep process tree),
 * so a cancelled search reaches quiescence and the model gets a deterministic
 * result at the deadline instead of waiting for the scan.
 *
 * Every Config field is volatile: the Plugins page edits them through the
 * settings service, the Loader swaps the values in place, and this plugin reads
 * them again on each dispatch — no reload, no restart.
 *
 * @module dsh-fs-search-timeout
 */

import Schema from '@deepseek-ai/schemastery'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'fs-search-timeout'

/** Tools service: `tools/execute` is the around-dispatch waterfall. */
export const inject = ['tools']

/** Budget applied when a row omits it. */
const DEFAULT_TIMEOUT_MS = 8_000

/** Watched tools when a row omits them. */
const DEFAULT_TOOLS = ['glob', 'grep']

/**
 * Plugin configuration. Volatile fields are the ones the configuration page
 * exposes; the Loader hands them to `apply` as refs, so reads go through
 * {@link plainConfig}.
 */
export interface Config {
  /** Set false to stop timing searches without unloading the plugin. */
  enabled: boolean
  /** Budget in milliseconds shared by the watched tools. */
  timeoutMs: number
  /** Per-tool budget in milliseconds; 0 or absent follows `timeoutMs`. */
  perToolTimeoutMs: Record<string, number>
  /** Tools to watch. */
  tools: string[]
  /** Reminder shown to the model, replacing the built-in guidance when non-empty. */
  notice: string
}

/**
 * Config declared through Schemastery so Cordis validates the row and the
 * settings form can project it. Every field is volatile: the Loader swaps the
 * value in place and the settings page writes it without a reload. The runtime
 * value is a plain Schema; the annotation is omitted because volatile fields
 * type their defaults as `Volatile<T>`, which {@link resolveConfig} unwraps.
 */
export const Config = Schema.object({
  enabled: Schema.boolean().volatile().default(true).description('Time searches at all'),
  timeoutMs: Schema.number().volatile().min(1).default(DEFAULT_TIMEOUT_MS).description('Budget in milliseconds'),
  perToolTimeoutMs: Schema.dict(Schema.number().min(0))
    .volatile()
    .default({})
    .description('Per-tool budget; 0 or absent follows timeoutMs'),
  tools: Schema.array(Schema.string()).volatile().default([...DEFAULT_TOOLS]).description('Tools to watch'),
  notice: Schema.string().volatile().default('').description('Reminder for the model; empty uses the built-in one'),
})

/** One content block of a tool result, as the registry normalizes it. */
export interface TextBlock {
  type: string
  text: string
}

/** The `isError` result substituted when a search exceeds its budget. */
export interface TimeoutResult {
  content: TextBlock[]
  isError: true
  error: { message: string; info: { name: string; code: string } }
}

/** An ordinary tool result, left untouched by this plugin. */
export interface PassthroughResult {
  content: unknown[]
  isError: boolean
  error?: { message: string; info?: { name: string; code: string } }
}

/** Any result the wrapped dispatch may settle with. */
export type ExecutionResult = TimeoutResult | PassthroughResult | Record<string, unknown>

/** The dispatch shape this plugin reads and rewrites. */
export interface DispatchExecution {
  name: string
  arguments?: unknown
  signal: AbortSignal
}

/** The shape the plugin uses after normalization. */
export interface Settings {
  enabled: boolean
  limits: Map<string, number>
  notice: string
}

/**
 * Reminder appended to a cancelled search. It names the three levers the search
 * tools actually expose (`path`, `include`, `pattern`) and the code-index
 * alternative, because "timed out" alone invites the same call again.
 */
const DEFAULT_GUIDANCE = [
  'Retrying it unchanged will time out again. Narrow the call first:',
  '- set `path` to ONE project or one subdirectory — not a workspace root that holds several repositories',
  '- add `include` (for example "*.go" or "*.{ts,vue}") and tighten `pattern`',
  '- resolve symbols and call chains from a code index instead of scanning text',
].join('\n')

/** Longest argument excerpt echoed back, so the error stays small. */
const ARG_PREVIEW_MAX = 120

/**
 * Unwrap a Loader Volatile ref into its value. A volatile Config field arrives
 * as a box whose `get()` the Loader swaps in place; a plain row config (tests,
 * older profiles) passes through unchanged.
 */
export function plainConfig(value: unknown): unknown {
  let current: unknown = value
  while (typeof current === 'function') current = (current as () => unknown)()
  if (current !== null && typeof current === 'object' && typeof (current as { get?: unknown }).get === 'function') {
    return plainConfig((current as { get: () => unknown }).get())
  }
  if (current === null || typeof current !== 'object') return current
  if (Array.isArray(current)) return current.map(plainConfig)
  return Object.fromEntries(Object.entries(current as Record<string, unknown>).map(([key, entry]) => [key, plainConfig(entry)]))
}

/** The runtime schema as a callable validator; the declared type carries `Volatile<T>` defaults. */
const validate = Config as unknown as (value: unknown) => Partial<Config>

/**
 * Apply schema defaults and unwrap refs, so callers always see plain values.
 *
 * @param raw - the row config as the Loader supplied it.
 * @returns the resolved config; invalid values fall back to schema defaults.
 */
export function resolveConfig(raw: unknown): Config {
  const plain = plainConfig(raw) ?? {}
  try {
    return plainConfig(validate(plain)) as Config
  } catch {
    // A hand-edited row with an out-of-range value must not break the load: the
    // documented defaults take over, and the settings page shows the resolved
    // values so the bad field is visible there.
    return plainConfig(validate({})) as Config
  }
}

/**
 * Accept a positive integer only; anything else falls back. A malformed value in
 * `cordis.patch.yml` or a half-typed form field must not silently drop the cap.
 */
function positiveInteger(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : fallback
}

/**
 * Read the plugin row into the shape {@link apply} uses.
 *
 * @param config - the row's `config`, resolved or raw.
 * @returns the effective enablement, per-tool budgets, and reminder.
 */
export function normalizeSettings(config?: Partial<Config> | null): Settings {
  const raw = resolveConfig(config)
  const enabled = raw.enabled !== false
  const base = positiveInteger(raw.timeoutMs, DEFAULT_TIMEOUT_MS)

  const declared = Array.isArray(raw.tools)
    ? raw.tools.filter((tool): tool is string => typeof tool === 'string' && tool.length > 0)
    : DEFAULT_TOOLS
  const perTool: Record<string, unknown> =
    raw.perToolTimeoutMs !== null && typeof raw.perToolTimeoutMs === 'object' ? raw.perToolTimeoutMs : {}

  const limits = new Map<string, number>()
  for (const tool of declared) {
    const own = Math.trunc(Number(perTool[tool]))
    limits.set(tool, Number.isFinite(own) && own > 0 ? own : base)
  }

  const notice = typeof raw.notice === 'string' && raw.notice.trim().length > 0 ? raw.notice.trim() : ''
  return { enabled, limits, notice }
}

/**
 * One-line excerpt of a model-supplied argument value.
 */
function preview(value: unknown): string {
  if (typeof value !== 'string') return ''
  const flat = value.replace(/\s+/g, ' ').trim()
  return flat.length > ARG_PREVIEW_MAX ? `${flat.slice(0, ARG_PREVIEW_MAX)}…` : flat
}

/**
 * Build the error result that replaces a cancelled search.
 *
 * @param toolName - `glob` or `grep`.
 * @param limitMs - the budget that expired.
 * @param args - the call's parsed arguments (echoed to show what was searched).
 * @param notice - the reminder, or '' for the built-in guidance.
 * @returns an `isError` tool result.
 */
export function timeoutResult(toolName: string, limitMs: number, args: unknown, notice: string): TimeoutResult {
  const called: Record<string, unknown> = args !== null && typeof args === 'object' ? (args as Record<string, unknown>) : {}
  const echoed = [
    ['path', preview(called.path)],
    ['pattern', preview(called.pattern)],
    ['include', preview(called.include)],
  ]
    .filter(([, value]) => value.length > 0)
    .map(([key, value]) => `${key}: ${value}`)

  const lines = [
    `Error: ${toolName} exceeded its ${limitMs}ms budget and was cancelled before it finished.`,
    echoed.length > 0 ? `This call — ${echoed.join('; ')}` : '',
    notice.length > 0 ? notice : DEFAULT_GUIDANCE,
  ].filter((line) => line.length > 0)

  const text = lines.join('\n')
  return {
    content: [{ type: 'text', text }],
    isError: true,
    error: { message: text, info: { name: 'SearchTimeoutError', code: 'SEARCH_TIMEOUT' } },
  }
}

/** The slice of the plugin context this plugin uses. */
export interface PluginContext {
  on(
    event: 'tools/execute',
    listener: (exec: DispatchExecution, next: () => Promise<ExecutionResult>) => Promise<ExecutionResult>,
  ): unknown
  /** Present at runtime; carries the live, volatile Config refs. */
  fiber?: { config?: unknown }
}

/**
 * Register the deadline wrapper for the configured search tools. The row config
 * is read again on every dispatch, so a settings-page edit takes effect at once.
 *
 * @param ctx - plugin context; `on` binds the listener to this plugin's effect.
 * @param config - the plugin row's `config`.
 */
export function apply(ctx: PluginContext, config?: Partial<Config>): void {
  const current = (): Settings => normalizeSettings(plainConfig(ctx.fiber?.config ?? config) as Partial<Config>)

  ctx.on('tools/execute', async (exec, next) => {
    const settings = current()
    if (!settings.enabled) return next()

    const limitMs = settings.limits.get(exec.name)
    if (limitMs === undefined) return next()

    const upstream = exec.signal
    const controller = new AbortController()
    let expired = false

    // The caller's cancellation (turn stop, parent call) still aborts the derived
    // signal; only our own timer sets `expired`, so an upstream cancel keeps its
    // original result instead of being reported as a search budget timeout.
    const abortFromUpstream = (): void => controller.abort(upstream.reason)
    if (upstream.aborted) abortFromUpstream()
    else upstream.addEventListener('abort', abortFromUpstream, { once: true })

    const timer = setTimeout(() => {
      expired = true
      controller.abort(new Error(`${exec.name} exceeded ${limitMs}ms`))
    }, limitMs)

    exec.signal = controller.signal
    try {
      const result = await next()
      return expired ? timeoutResult(exec.name, limitMs, exec.arguments, settings.notice) : result
    } catch (error) {
      if (expired) return timeoutResult(exec.name, limitMs, exec.arguments, settings.notice)
      throw error
    } finally {
      clearTimeout(timer)
      upstream.removeEventListener('abort', abortFromUpstream)
      exec.signal = upstream
    }
  })
}
