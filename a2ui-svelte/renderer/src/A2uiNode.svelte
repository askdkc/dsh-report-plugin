<script>
  import A2uiNode from './A2uiNode.svelte'
  import Tabs from './Tabs.svelte'
  import Modal from './Modal.svelte'
  import ChoicePicker from './ChoicePicker.svelte'
  import { evaluateChecks, resolveOr } from './evaluate.js'
  import { getPointer, resolvePointer } from './pointer.js'
  import { toBoolean, toDisplayString, toNumber } from './functions.js'
  import { renderInlineMarkdown } from './markdown.js'
  import { safeMediaUrl, safeSvgPath } from './url.js'
  import { iconPaths } from './icons.js'

  let { tree, surfaceId, id, scope = '', index = undefined, api, onTrigger = undefined } = $props()

  const JUSTIFY = { start: 'flex-start', center: 'center', end: 'flex-end', spaceBetween: 'space-between', spaceAround: 'space-around', spaceEvenly: 'space-evenly', stretch: 'stretch' }
  const ALIGN = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch' }
  const FIT = { contain: 'contain', cover: 'cover', fill: 'fill', none: 'none', scaleDown: 'scale-down' }
  const IMAGE_VARIANTS = ['icon', 'avatar', 'smallFeature', 'mediumFeature', 'largeFeature', 'header']

  const surface = $derived(tree.surfaces[surfaceId])
  const comp = $derived(surface?.components[id])
  const type = $derived(comp?.component ?? '')
  const ctx = $derived({
    surface,
    scopePath: scope,
    index,
    locale: api.locale,
    openUrl: url => api.openUrl(url),
    userGesture: false,
  })

  function compose(...styles) {
    const parts = styles.filter(style => typeof style === 'string' && style !== '')
    return parts.length === 0 ? undefined : parts.join(';')
  }

  // Accessibility attributes shared by every component root.
  const acc = $derived.by(() => {
    const raw = comp && comp['@accessibility']
    if (!raw || typeof raw !== 'object') return {}
    return {
      label: resolveOr(raw.label, ctx, undefined),
      description: resolveOr(raw.description, ctx, undefined),
      live: resolveOr(raw.live, ctx, undefined),
      hidden: toBoolean(resolveOr(raw.hidden, ctx, false)),
    }
  })
  const a11yAttrs = $derived({
    'aria-label': acc.label === undefined ? undefined : toDisplayString(acc.label),
    'aria-description': acc.description === undefined ? undefined : toDisplayString(acc.description),
    'aria-live': acc.live === 'polite' || acc.live === 'assertive' ? acc.live : undefined,
    'aria-hidden': acc.hidden ? 'true' : undefined,
    'hidden': acc.hidden || undefined,
  })

  const weight = $derived(comp && comp.weight !== undefined ? toNumber(resolveOr(comp.weight, ctx, Number.NaN)) : Number.NaN)
  const growStyle = $derived(Number.isFinite(weight) ? `flex:${weight} 1 0;min-width:0;min-height:0` : undefined)

  const checks = $derived(comp ? evaluateChecks(comp['@checks'], ctx) : [])
  const invalid = $derived(checks.some(check => (check.severity ?? 'error') === 'error'))
  const checkMessages = $derived(checks.map(check => toDisplayString(check.message)).filter(message => message !== ''))

  // Text
  const text = $derived(toDisplayString(resolveOr(comp?.text, ctx, '')))
  const textVariant = $derived(comp?.variant === 'caption' ? 'caption' : 'body')

  // Media
  const mediaUrl = $derived(safeMediaUrl(toDisplayString(resolveOr(comp?.url, ctx, ''))))
  const imageAlt = $derived(toDisplayString(resolveOr(comp?.description, ctx, '')))
  const imageFit = $derived(FIT[comp?.fit] ?? 'fill')
  const imageVariant = $derived(IMAGE_VARIANTS.includes(comp?.variant) ? comp.variant : 'mediumFeature')
  const posterUrl = $derived(safeMediaUrl(toDisplayString(resolveOr(comp?.posterUrl, ctx, ''))))

  // Icon
  const iconName = $derived(resolveOr(comp?.name, ctx, ''))
  const iconSize = 20
  const iconLabel = $derived(typeof iconName === 'string' ? iconName : toDisplayString(acc.label ?? 'icon'))
  const iconSvg = $derived(iconPaths(iconName).map(path => safeSvgPath(path)).filter(path => path !== null))

  // Containers
  const rowJustify = $derived(JUSTIFY[comp?.justify] ?? 'flex-start')
  const rowAlign = $derived(ALIGN[comp?.align] ?? 'stretch')
  const columnJustify = $derived(JUSTIFY[comp?.justify] ?? 'flex-start')
  const columnAlign = $derived(ALIGN[comp?.align] ?? 'stretch')
  const listDirection = $derived(comp?.direction === 'horizontal' ? 'horizontal' : 'vertical')
  const listAlign = $derived(ALIGN[comp?.align] ?? 'stretch')

  function childItems(raw) {
    if (Array.isArray(raw)) {
      return raw
        .map((childId, position) => (typeof childId === 'string' ? { key: `${childId}:${position}`, id: childId, scope, index } : null))
        .filter(Boolean)
    }
    if (raw && typeof raw === 'object' && typeof raw.componentId === 'string' && typeof raw.path === 'string') {
      const arrayPointer = resolvePointer(scope, raw.path)
      const value = getPointer(surface?.dataModel, arrayPointer)
      if (!Array.isArray(value)) return []
      return value.map((_, position) => ({
        key: `${raw.componentId}:${position}`,
        id: raw.componentId,
        scope: `${arrayPointer}/${position}`,
        index: position,
      }))
    }
    return []
  }

  // Button
  const buttonVariant = $derived(['default', 'primary', 'borderless'].includes(comp?.variant) ? comp.variant : 'default')

  // Inputs
  const fieldLabel = $derived(toDisplayString(resolveOr(comp?.label, ctx, '')))
  const fieldValue = $derived(toDisplayString(resolveOr(comp?.value, ctx, '')))
  const fieldPlaceholder = $derived(toDisplayString(resolveOr(comp?.placeholder, ctx, '')))
  const fieldVariant = $derived(['longText', 'number', 'obscured', 'shortText'].includes(comp?.variant) ? comp.variant : 'shortText')
  const fieldType = $derived(fieldVariant === 'obscured' ? 'password' : fieldVariant === 'number' ? 'number' : 'text')
  const fieldId = $derived(`a2ui-${api.uid(surfaceId, `${comp?.id ?? id}-${scope}`)}`)
  const checkboxValue = $derived(toBoolean(resolveOr(comp?.value, ctx, false)))
  const checkboxLabel = $derived(toDisplayString(resolveOr(comp?.label, ctx, '')))
  const sliderLabel = $derived(toDisplayString(resolveOr(comp?.label, ctx, '')))
  const sliderMin = $derived.by(() => {
    const value = toNumber(resolveOr(comp?.min, ctx, 0))
    return Number.isFinite(value) ? value : 0
  })
  const sliderMax = $derived.by(() => {
    const value = toNumber(resolveOr(comp?.max, ctx, 100))
    return Number.isFinite(value) ? value : 100
  })
  const sliderValue = $derived.by(() => {
    const value = toNumber(resolveOr(comp?.value, ctx, sliderMin))
    return Number.isFinite(value) ? value : sliderMin
  })
  const sliderStep = $derived.by(() => {
    const steps = Number(comp?.steps)
    const span = sliderMax - sliderMin
    if (!Number.isFinite(steps) || steps < 1 || !(span > 0)) return 'any'
    return span / Math.round(steps)
  })
  const dateLabel = $derived(toDisplayString(resolveOr(comp?.label, ctx, '')))
  const dateType = $derived(comp?.enableDate && comp?.enableTime ? 'datetime-local' : comp?.enableTime ? 'time' : 'date')
  const dateValue = $derived.by(() => {
    const raw = toDisplayString(resolveOr(comp?.value, ctx, ''))
    if (raw === '') return ''
    if (dateType === 'datetime-local') {
      const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/u.exec(raw)
      return match ? `${match[1]}T${match[2]}` : raw.slice(0, 16)
    }
    if (dateType === 'time') {
      const match = /(?:T|\s|^)(\d{2}:\d{2})/u.exec(raw)
      return match ? match[1] : raw
    }
    return raw.slice(0, 10)
  })
  const dateMin = $derived(toDisplayString(resolveOr(comp?.min, ctx, '')))
  const dateMax = $derived(toDisplayString(resolveOr(comp?.max, ctx, '')))

  function onTextInput(event) {
    const raw = event.currentTarget.value
    const value = fieldVariant === 'number' && raw !== '' && Number.isFinite(Number(raw)) ? Number(raw) : raw
    api.write(comp.value, value, ctx)
  }

  function onAction(event) {
    event.stopPropagation()
    if (onTrigger) onTrigger()
    else api.action(comp.action, ctx)
  }
</script>

{#if comp}
  {#if type === 'Text'}
    <span class="a2ui-text a2ui-text-{textVariant}" {...a11yAttrs} style={growStyle}>{@html renderInlineMarkdown(text)}</span>
  {:else if type === 'Image'}
    {#if mediaUrl}
      <img
        class="a2ui-image a2ui-image-{imageVariant}"
        src={mediaUrl}
        alt={imageAlt}
        loading="lazy"
        {...a11yAttrs}
        style={compose(growStyle, `object-fit:${imageFit}`)}
      />
    {:else}
      <span class="a2ui-image-fallback" {...a11yAttrs} style={growStyle}>{imageAlt || api.strings.imageUnavailable}</span>
    {/if}
  {:else if type === 'Icon'}
    <span
      class="a2ui-icon"
      {...a11yAttrs}
      role={acc.label !== undefined ? 'img' : undefined}
      aria-label={acc.label !== undefined ? toDisplayString(acc.label) : undefined}
      title={acc.label !== undefined ? undefined : iconLabel}
      style={compose(growStyle, `width:${iconSize}px;height:${iconSize}px`)}
    >
      <svg viewBox="0 0 24 24" width={iconSize} height={iconSize} aria-hidden="true" focusable="false" fill="currentColor">
        {#each iconSvg as d (d)}<path {d} />{/each}
      </svg>
    </span>
  {:else if type === 'Video'}
    {#if mediaUrl}
      <!-- svelte-ignore a11y_media_has_caption -->
      <video class="a2ui-video" controls preload="metadata" src={mediaUrl} poster={posterUrl ?? undefined} {...a11yAttrs} style={growStyle}></video>
    {/if}
  {:else if type === 'AudioPlayer'}
    {#if mediaUrl}
      <span class="a2ui-audio" {...a11yAttrs} style={growStyle}>
        <audio controls preload="metadata" src={mediaUrl}></audio>
        {#if imageAlt}<span class="a2ui-text a2ui-text-caption">{imageAlt}</span>{/if}
      </span>
    {/if}
  {:else if type === 'Row'}
    <div class="a2ui-row" {...a11yAttrs} style={compose(growStyle, `justify-content:${rowJustify};align-items:${rowAlign}`)}>
      {#each childItems(comp.children) as item (item.key)}
        <A2uiNode id={item.id} {tree} {surfaceId} scope={item.scope} index={item.index} {api} />
      {/each}
    </div>
  {:else if type === 'Column'}
    <div class="a2ui-col" {...a11yAttrs} style={compose(growStyle, `justify-content:${columnJustify};align-items:${columnAlign}`)}>
      {#each childItems(comp.children) as item (item.key)}
        <A2uiNode id={item.id} {tree} {surfaceId} scope={item.scope} index={item.index} {api} />
      {/each}
    </div>
  {:else if type === 'List'}
    <div class="a2ui-list a2ui-list-{listDirection}" {...a11yAttrs} style={compose(growStyle, `align-items:${listAlign}`)}>
      {#each childItems(comp.children) as item (item.key)}
        <A2uiNode id={item.id} {tree} {surfaceId} scope={item.scope} index={item.index} {api} />
      {/each}
    </div>
  {:else if type === 'Card'}
    <div class="a2ui-card" {...a11yAttrs} style={growStyle}>
      {#if comp.child}
        <A2uiNode id={comp.child} {tree} {surfaceId} {scope} {index} {api} />
      {/if}
    </div>
  {:else if type === 'Tabs'}
    <Tabs {comp} {ctx} {api} {tree} {surfaceId} {scope} {index} {growStyle} {a11yAttrs} />
  {:else if type === 'Modal'}
    <Modal {comp} {ctx} {api} {tree} {surfaceId} {scope} {index} {growStyle} {a11yAttrs} />
  {:else if type === 'Divider'}
    {#if comp.axis === 'vertical'}
      <span class="a2ui-divider-vertical" role="separator" aria-orientation="vertical" {...a11yAttrs} style={growStyle}></span>
    {:else}
      <hr class="a2ui-divider" {...a11yAttrs} style={growStyle} />
    {/if}
  {:else if type === 'Button'}
    <button
      type="button"
      class="a2ui-button a2ui-button-{buttonVariant}"
      {...a11yAttrs}
      style={growStyle}
      disabled={invalid || api.ui.pending}
      title={checkMessages[0] ?? undefined}
      onclick={onAction}
    >
      {#if comp.child}
        <A2uiNode id={comp.child} {tree} {surfaceId} {scope} {index} {api} />
      {/if}
    </button>
  {:else if type === 'TextField'}
    <label class="a2ui-field" {...a11yAttrs} style={growStyle}>
      <span class="a2ui-label">{fieldLabel}</span>
      {#if fieldVariant === 'longText'}
        <textarea
          class="a2ui-input"
          id={fieldId}
          rows="3"
          placeholder={fieldPlaceholder || undefined}
          value={fieldValue}
          oninput={onTextInput}
        ></textarea>
      {:else}
        <input
          class="a2ui-input"
          id={fieldId}
          type={fieldType}
          placeholder={fieldPlaceholder || undefined}
          value={fieldValue}
          oninput={onTextInput}
        />
      {/if}
      {#if checkMessages.length > 0}
        <span class="a2ui-errors" role="alert">
          {#each checkMessages as message}<span>{message}</span>{/each}
        </span>
      {/if}
    </label>
  {:else if type === 'CheckBox'}
    <label class="a2ui-check" {...a11yAttrs} style={growStyle}>
      <input type="checkbox" checked={checkboxValue} onchange={event => api.write(comp.value, event.currentTarget.checked, ctx)} />
      <span>{checkboxLabel}</span>
      {#if checkMessages.length > 0}
        <span class="a2ui-errors" role="alert">{checkMessages.join(' ')}</span>
      {/if}
    </label>
  {:else if type === 'ChoicePicker'}
    <ChoicePicker {comp} {ctx} {api} {growStyle} {a11yAttrs} errors={checkMessages} />
  {:else if type === 'Slider'}
    <label class="a2ui-field" {...a11yAttrs} style={growStyle}>
      {#if sliderLabel}<span class="a2ui-label">{sliderLabel}</span>{/if}
      <span class="a2ui-slider">
        <input
          type="range"
          min={sliderMin}
          max={sliderMax}
          step={sliderStep}
          value={sliderValue}
          aria-label={sliderLabel ? undefined : api.strings.value}
          oninput={event => api.write(comp.value, Number(event.currentTarget.value), ctx)}
        />
        <output>{sliderValue}</output>
      </span>
      {#if checkMessages.length > 0}
        <span class="a2ui-errors" role="alert">{checkMessages.join(' ')}</span>
      {/if}
    </label>
  {:else if type === 'DateTimeInput'}
    <label class="a2ui-field" {...a11yAttrs} style={growStyle}>
      {#if dateLabel}<span class="a2ui-label">{dateLabel}</span>{/if}
      <input
        class="a2ui-input"
        type={dateType}
        value={dateValue}
        min={dateMin || undefined}
        max={dateMax || undefined}
        onchange={event => api.write(comp.value, event.currentTarget.value, ctx)}
      />
      {#if checkMessages.length > 0}
        <span class="a2ui-errors" role="alert">{checkMessages.join(' ')}</span>
      {/if}
    </label>
  {/if}
{/if}
