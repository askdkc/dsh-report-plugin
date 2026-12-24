<script>
  import A2uiNode from './A2uiNode.svelte'
  import { resolveOr } from './evaluate.js'
  import { toDisplayString } from './functions.js'

  let { comp, ctx, api, tree, surfaceId, scope, index, growStyle, a11yAttrs } = $props()

  let selected = $state(0)
  let tabButtons = $state([])
  const tabs = $derived((Array.isArray(comp.tabs) ? comp.tabs : [])
    .filter(tab => tab && typeof tab === 'object')
    .map((tab, position) => ({
      key: `${position}:${tab.child ?? ''}`,
      title: toDisplayString(resolveOr(tab.title, ctx, `Tab ${position + 1}`)),
      child: tab.child,
    })))
  const active = $derived(tabs.length === 0 ? -1 : Math.min(Math.max(selected, 0), tabs.length - 1))
  const baseId = $derived(`a2ui-tabs-${api.uid(surfaceId, comp.id)}`)

  function select(position) {
    if (position === active) return
    selected = position
  }

  function move(event) {
    if (tabs.length === 0) return
    let next = -1
    if (event.key === 'ArrowRight') next = (active + 1) % tabs.length
    else if (event.key === 'ArrowLeft') next = (active - 1 + tabs.length) % tabs.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = tabs.length - 1
    if (next === -1) return
    event.preventDefault()
    selected = next
    tabButtons[next]?.focus()
  }
</script>

<div class="a2ui-tabs" {...a11yAttrs} style={growStyle}>
  <div class="a2ui-tablist" role="tablist" tabindex="-1" onkeydown={move}>
    {#each tabs as tab, position (tab.key)}
      <button
        bind:this={tabButtons[position]}
        type="button"
        role="tab"
        class="a2ui-tab"
        id={`${baseId}-tab-${position}`}
        aria-selected={position === active}
        aria-controls={`${baseId}-panel-${position}`}
        tabindex={position === active ? 0 : -1}
        onclick={() => select(position)}
      >{tab.title}</button>
    {/each}
  </div>
  {#if active >= 0}
    <div class="a2ui-tabpanel" role="tabpanel" id={`${baseId}-panel-${active}`} aria-labelledby={`${baseId}-tab-${active}`}>
      <A2uiNode id={tabs[active].child} {tree} {surfaceId} scope={scope} {index} {api} />
    </div>
  {/if}
</div>
