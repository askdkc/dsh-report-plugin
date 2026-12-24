<script>
  import A2uiNode from './A2uiNode.svelte'
  import { setData as writeData } from './protocol.js'
  import { resolvePointer } from './pointer.js'
  import { callFunction, resolveValue } from './evaluate.js'
  import { isFunctionCall, isPlainObject, toDisplayString } from './functions.js'
  import { safeLinkUrl } from './url.js'
  import { stringsFor } from './strings.js'

  let { initialState, errors = [], locale = 'en-US', onAction } = $props()

  // The element remounts this component whenever the fence text changes.
  // svelte-ignore state_referenced_locally
  let state = $state.raw(initialState)
  let statusTimer
  const strings = $derived(stringsFor(locale))
  const ui = $state({ pending: false, status: '', tone: 'info' })

  function uid(surfaceId, key) {
    return `${String(surfaceId).replace(/[^\w-]/gu, '_')}-${String(key).replace(/[^\w-]/gu, '_')}`
  }

  function setStatus(text, tone = 'info', clearAfter = 0) {
    ui.status = text
    ui.tone = tone
    if (statusTimer) clearTimeout(statusTimer)
    statusTimer = undefined
    if (clearAfter > 0) {
      statusTimer = setTimeout(() => {
        ui.status = ''
        statusTimer = undefined
      }, clearAfter)
    }
  }

  $effect(() => () => {
    if (statusTimer) clearTimeout(statusTimer)
    statusTimer = undefined
  })

  async function sendAction(action) {
    ui.pending = true
    setStatus(strings.sending, 'info')
    try {
      if (typeof onAction === 'function') await onAction(action)
      else if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('a2ui-action', { detail: action }))
      setStatus(strings.sent, 'success', 5000)
    } catch (error) {
      setStatus(`${strings.sendFailed}: ${error?.message ?? String(error)}`, 'error')
    } finally {
      ui.pending = false
    }
  }

  /** Operations shared with every nested component through props. */
  const api = {
    get locale() {
      return locale
    },
    ui,
    uid,
    get strings() {
      return strings
    },
    openUrl(url) {
      const href = safeLinkUrl(url, typeof window !== 'undefined' ? window.location.href : undefined)
      if (!href) {
        setStatus(strings.invalidUrl, 'error', 5000)
        return
      }
      if (typeof window !== 'undefined') window.open(href, '_blank', 'noopener,noreferrer')
    },
    write(rawValue, value, ctx) {
      if (!isPlainObject(rawValue) || typeof rawValue['@path'] !== 'string') return
      const surface = ctx.surface
      if (!surface) return
      state = writeData(state, surface.surfaceId, resolvePointer(ctx.scopePath, rawValue['@path']), value)
    },
    action(rawAction, ctx) {
      if (!isPlainObject(rawAction)) return
      const actx = { ...ctx, userGesture: true }
      try {
        if (isPlainObject(rawAction.event)) {
          if (ui.pending) return
          const event = rawAction.event
          const context = {}
          if (isPlainObject(event.context)) {
            for (const [key, raw] of Object.entries(event.context)) context[key] = resolveValue(raw, actx)
          }
          const action = { name: String(event.name ?? ''), context }
          if (event.userMessage !== undefined) action.userMessage = toDisplayString(resolveValue(event.userMessage, actx))
          void sendAction(action)
        } else if (isFunctionCall(rawAction.functionCall)) {
          const ref = rawAction.functionCall
          const args = {}
          if (isPlainObject(ref.args)) {
            for (const [key, raw] of Object.entries(ref.args)) args[key] = resolveValue(raw, actx)
          }
          callFunction(ref['@call'], args, actx)
        }
      } catch (error) {
        setStatus(error?.message ?? String(error), 'error', 5000)
      }
    },
  }
</script>

<div class="a2ui-root">
  {#each state.order as surfaceId (surfaceId)}
    {#if state.surfaces[surfaceId]?.components?.root}
      <div class="a2ui-surface" data-a2ui-surface={surfaceId}>
        <A2uiNode tree={state} {surfaceId} id="root" scope="" {api} />
      </div>
    {:else}
      <p class="a2ui-empty">{strings.empty}</p>
    {/if}
  {/each}
  {#if errors.length > 0}
    <details class="a2ui-problems" open>
      <summary>{strings.problems} ({errors.length})</summary>
      <ul>
        {#each errors as error}
          <li><code>{error.code}</code> {error.message}</li>
        {/each}
      </ul>
    </details>
  {/if}
  {#if ui.status}
    <div class="a2ui-status a2ui-status-{ui.tone}" role="status" aria-live="polite">{ui.status}</div>
  {/if}
</div>
