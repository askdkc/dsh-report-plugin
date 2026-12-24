<script>
  import { resolveOr } from './evaluate.js'
  import { toDisplayString } from './functions.js'

  let { comp, ctx, api, growStyle, a11yAttrs, errors = [] } = $props()

  let filterText = $state('')
  const options = $derived((Array.isArray(comp.options) ? comp.options : [])
    .filter(option => option && typeof option === 'object')
    .map(option => ({
      value: String(option.value ?? ''),
      label: toDisplayString(resolveOr(option.label, ctx, String(option.value ?? ''))),
    })))
  const resolvedValue = $derived.by(() => {
    const value = resolveOr(comp.value, ctx, [])
    return Array.isArray(value) ? value.map(String) : []
  })
  const selected = $derived(new Set(resolvedValue))
  const multiple = $derived(comp.variant === 'multipleSelection')
  const label = $derived(toDisplayString(resolveOr(comp.label, ctx, '')))
  const displayStyle = $derived(comp.displayStyle === 'chips' ? 'chips' : 'checkbox')
  const visible = $derived.by(() => {
    const needle = filterText.trim().toLowerCase()
    if (needle === '') return options
    return options.filter(option => option.label.toLowerCase().includes(needle) || option.value.toLowerCase().includes(needle))
  })
  const groupName = $derived(`a2ui-choice-${api.uid(ctx.surface?.surfaceId ?? 'surface', comp.id)}`)

  function toggle(value) {
    const current = resolvedValue
    let next
    if (multiple) next = current.includes(value) ? current.filter(item => item !== value) : [...current, value]
    else next = current.includes(value) ? [] : [value]
    api.write(comp.value, next, ctx)
  }
</script>

<div class="a2ui-field a2ui-choice" {...a11yAttrs} style={growStyle}>
  {#if label}<span class="a2ui-label">{label}</span>{/if}
  {#if comp.filterable}
    <input
      class="a2ui-input a2ui-filter"
      type="search"
      placeholder={api.strings.filter}
      aria-label={api.strings.filter}
      bind:value={filterText}
    />
  {/if}
  {#if displayStyle === 'chips'}
    <div class="a2ui-chips" role={multiple ? 'group' : 'radiogroup'} aria-label={label || undefined}>
      {#each visible as option (option.value)}
        <button
          type="button"
          class="a2ui-chip{selected.has(option.value) ? ' a2ui-chip-on' : ''}"
          aria-pressed={selected.has(option.value)}
          onclick={() => toggle(option.value)}
        >{option.label}</button>
      {/each}
    </div>
  {:else}
    <div class="a2ui-options" role={multiple ? 'group' : 'radiogroup'} aria-label={label || undefined}>
      {#each visible as option (option.value)}
        <label class="a2ui-check">
          <input
            type={multiple ? 'checkbox' : 'radio'}
            name={multiple ? undefined : groupName}
            checked={selected.has(option.value)}
            onchange={() => toggle(option.value)}
          />
          <span>{option.label}</span>
        </label>
      {/each}
    </div>
  {/if}
  {#if visible.length === 0}<span class="a2ui-muted">{api.strings.noMatches}</span>{/if}
  {#if errors.length > 0}
    <div class="a2ui-errors" role="alert">
      {#each errors as message}<div>{message}</div>{/each}
    </div>
  {/if}
</div>
