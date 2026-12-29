/**
 * DSH client half of `@local/a2ui-svelte`.
 *
 * Registers the `a2ui` Markdown fence layer in every session's chat flow. A
 * settled fence is handed to the Svelte-based custom element built into this
 * bundle; while the answer is still streaming, the ordinary code block stays
 * visible. Event actions are sent back into the open Session as a user message
 * so the agent can answer or emit an updated surface.
 */
const PLUGIN_ID = '@local/a2ui-svelte'
const FENCE_ID = PLUGIN_ID + '/a2ui'

/**
 * Build the plugin from the loader's module table.
 * @param {Function} require - module resolver for shared client modules.
 */
function createA2uiPlugin(require) {
  const React = require('react')
  const h = React.createElement
  let remote = null

  /** Copy shown inside the surface follows the page language. */
  function A2uiFence({ code, streaming, children, sessionId }) {
    const hostRef = React.useRef(null)

    const sendAction = React.useCallback(async (action) => {
      if (typeof sessionId !== 'string' || sessionId === '') throw new Error('No active session for this answer')
      if (!remote?.session?.prompt) throw new Error('Sending messages is unavailable in this browser')
      const lines = ['A2UI action from the a2ui block above: event ' + JSON.stringify(action.name)]
      if (typeof action.userMessage === 'string' && action.userMessage !== '') lines.push('Message: ' + action.userMessage)
      lines.push('Context: ' + JSON.stringify(action.context ?? {}))
      lines.push('Please continue: reply to the user or emit an updated a2ui block.')
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
      const result = await remote.session.prompt({
        requestId: crypto.randomUUID(),
        sessionId,
        mode: 'queue',
        content: [{ type: 'text', text: lines.join('\n') }],
        ...(typeof timeZone === 'string' && timeZone !== '' ? { clientTimeZone: timeZone } : {}),
      })
      if (!result.ok) throw new Error(result.error?.message ?? 'The session refused the action message')
      return result.value
    }, [sessionId])

    React.useEffect(() => {
      const host = hostRef.current
      if (!host) return undefined
      host.onAction = sendAction
      host.setAttribute('lang', document.documentElement.lang || navigator.language || 'en')
      return () => { host.onAction = null }
    }, [sendAction, streaming])

    if (streaming) return children
    return h('a2ui-svelte-surface', { ref: hostRef, 'data-a2ui': code })
  }

  return {
    inject: ['slots', 'remote'],
    apply(ctx) {
      remote = ctx.remote
      try {
        installA2uiSvelte()
      } catch (error) {
        console.error('a2ui-svelte: the renderer could not be registered', error)
      }
      ctx.slots.inject('conversation.chat.markdown.fence', () => ctx.slots.register({
        name: 'conversation.chat.markdown.fence',
        key: 'a2ui',
        id: FENCE_ID,
      }, A2uiFence))
    },
  }
}

window.__ModuleLoader__.load({
  id: PLUGIN_ID,
  factory(require) {
    return createA2uiPlugin(require)
  },
  meta: () => ({ stylesheets: {} }),
})
