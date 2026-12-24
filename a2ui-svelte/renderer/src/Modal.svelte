<script>
  import A2uiNode from './A2uiNode.svelte'

  let { comp, ctx, api, tree, surfaceId, scope, index, growStyle, a11yAttrs } = $props()

  let open = $state(false)
  let dialogEl = $state(null)
  let lastFocused = null
  const strings = $derived(api.strings)

  function openDialog() {
    lastFocused = typeof document === 'undefined' ? null : document.activeElement
    open = true
  }

  function close() {
    if (!open) return
    open = false
    const target = lastFocused
    lastFocused = null
    queueMicrotask(() => {
      try {
        if (target && typeof target.focus === 'function') target.focus()
      } catch {
        // The previously focused element may have been removed meanwhile.
      }
    })
  }

  $effect(() => {
    if (open && dialogEl) dialogEl.focus()
  })

  function focusableInDialog() {
    if (!dialogEl) return []
    return [...dialogEl.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
      .filter(element => !element.disabled && !element.hidden)
  }

  function onKeydown(event) {
    if (event.key === 'Escape') {
      event.stopPropagation()
      close()
      return
    }
    if (event.key !== 'Tab' || !dialogEl) return
    const focusable = focusableInDialog()
    if (focusable.length === 0) {
      event.preventDefault()
      dialogEl.focus()
      return
    }
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    const root = dialogEl.getRootNode()
    const current = root && 'activeElement' in root ? root.activeElement : null
    if (event.shiftKey && (current === first || current === dialogEl)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && current === last) {
      event.preventDefault()
      first.focus()
    }
  }
</script>

<div class="a2ui-modal" {...a11yAttrs} style={growStyle}>
  <A2uiNode id={comp.trigger} {tree} {surfaceId} scope={scope} {index} {api} onTrigger={openDialog} />
</div>

{#if open}
  <div class="a2ui-modal-layer">
    <button type="button" class="a2ui-backdrop" aria-label={strings.close} onclick={close}></button>
    <div
      class="a2ui-dialog"
      role="dialog"
      aria-modal="true"
      aria-label={strings.dialog}
      tabindex="-1"
      bind:this={dialogEl}
      onkeydown={onKeydown}
    >
      <button type="button" class="a2ui-dialog-close" aria-label={strings.close} onclick={close}>×</button>
      <div class="a2ui-dialog-content">
        <A2uiNode id={comp.content} {tree} {surfaceId} scope={scope} {index} {api} />
      </div>
    </div>
  </div>
{/if}
