<script>
  import { prefersReducedMotion } from 'svelte/motion'
  import Scrolly from './pudding/Scrolly.svelte'
  import { formatValue } from '../lib/format.js'

  let { story, locale } = $props()
  let width = $state(0)
  let index = $state(0)
  let follow = $state(true)
  const wide = $derived(width >= 610)
  const scrolling = $derived(wide && follow && !prefersReducedMotion.current)
  const active = $derived(Math.min(index, story.steps.length - 1))
  const words = $derived(locale.startsWith('ja') ? ['場面','スクロールに連動','数値表']
    : locale.startsWith('zh') ? ['场景','随滚动切换','数据表'] : ['Scene','Follow scroll','Data table'])
  const colors = ['--vui-series-1','--vui-series-2','--vui-series-3','--vui-series-4','--vui-series-5','--vui-series-6']
  function measured(value) { return formatValue(value, {format:'measured', locale}) }
</script>

<div class="story" bind:clientWidth={width}>
  <div class="story-layout" class:scrolling>
    <figure class="plot">
      <figcaption>{story.steps[active].label}</figcaption>
      {#if story.unit}<p class="unit">{story.unit}</p>{/if}
      <dl>
        {#each story.labels as label, i}
          {@const value = story.steps[active].values[i]}
          <div class="series" style:--series-color={'var(' + colors[i] + ')'}>
            <dt>{label}</dt><dd>{measured(value)}</dd>
            {#if story.steps[active].symbols && story.maximum}
              <div class="symbols" style:--columns={story.maximum} aria-label={story.steps[active].symbols[i]}>
                {#each [...story.steps[active].symbols[i]] as symbol}<span>{symbol}</span>{/each}
              </div>
            {:else}
            <div class="track" aria-hidden="true"><div class="bar" style:width={(story.maximum ? value / story.maximum * 100 : 0) + '%'}></div></div>
            {/if}
          </div>
        {/each}
      </dl>
      <div class="axis" aria-hidden="true"><span>0</span>{#if story.maximum > 0}<span>{measured(story.maximum)}</span>{/if}</div>
      {#if wide && !prefersReducedMotion.current}<label class="follow"><input type="checkbox" bind:checked={follow}> {words[1]}</label>{/if}
    </figure>
    {#if scrolling}
      <Scrolly count={story.steps.length} onchange={i => index = i}>
        {#each story.steps as step, i}
          <section class="step" aria-current={active === i ? 'step' : undefined}><h4>{step.label}</h4><p>{step.detail}</p></section>
        {/each}
      </Scrolly>
    {:else}
      <div class="manual">
        <label>{words[0]} <select bind:value={index}>{#each story.steps as step, i}<option value={i}>{step.label}</option>{/each}</select></label>
        <p>{story.steps[active].detail}</p>
      </div>
    {/if}
  </div>
  <details class="values">
    <summary>{words[2]}</summary>
    <div class="table-wrap"><table>
      <thead><tr><th scope="col">{words[0]}</th>{#each story.labels as name}<th scope="col">{name}{story.unit ? ' (' + story.unit + ')' : ''}</th>{/each}</tr></thead>
      <tbody>{#each story.steps as step}<tr><th scope="row">{step.label}<small>{step.detail}</small></th>{#each step.values as value, i}<td>{measured(value)}
        {#if step.symbols}<code>{step.symbols[i]}</code>{/if}
        <div class="mini" aria-hidden="true"><span style:width={(story.maximum ? value / story.maximum * 100 : 0) + '%'} style:background={'var(' + colors[i] + ')'}></span></div>
      </td>{/each}</tr>{/each}</tbody>
    </table></div>
  </details>
</div>

<style>
  .story { min-width:0; }
  .scrolling { display:grid; grid-template-columns:minmax(0,1.35fr) minmax(0,1fr); align-items:start; gap:clamp(1rem,4%,3rem); }
  .plot { margin:0; padding:clamp(1rem,4%,2rem); border-top:3px solid var(--vui-accent); background:var(--vui-soft); color:var(--vui-ink); }
  .scrolling .plot { position:sticky; top:1rem; }
  figcaption { font:650 clamp(1.3rem,2.8vw,2rem)/1.25 var(--vui-font); overflow-wrap:anywhere; }
  .unit,.axis,.follow,.manual label,summary { color:var(--vui-muted); font-size:.82rem; }
  .unit { margin:.4rem 0; }
  dl { margin:1.65rem 0 .55rem; display:grid; gap:1.1rem; }
  .series { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:.2rem 1rem; }
  dt { font-weight:570; } dd { margin:0; font-weight:700; font-variant-numeric:tabular-nums; }
  .symbols { container-type:inline-size; grid-column:1/-1; display:grid; grid-template-columns:repeat(var(--columns), minmax(0, 1fr)); background:var(--vui-line); gap:1px; }
  .symbols span { display:grid; place-items:center; padding-block:.32em; color:var(--vui-ink); background:color-mix(in srgb,var(--series-color) 16%,var(--vui-paper)); border-block-end:3px solid var(--series-color); font:650 min(1.25rem, calc(90cqi / var(--columns)))/1.35 ui-monospace,monospace; }
  td code { display:block; overflow-wrap:anywhere; font-size:.86em; } .mini { min-width:2rem; height:.3rem; margin-top:.3rem; background:var(--vui-soft); } .mini span { display:block; height:100%; }
  .track { grid-column:1/-1; background:var(--vui-line); height:.85rem; }
  .bar { height:100%; background:var(--series-color); }
  @media (prefers-reduced-motion:no-preference) { .bar { transition:width .32s ease-out; } }
  .axis { display:flex; justify-content:space-between; font-variant-numeric:tabular-nums; }
  .follow { display:block; margin-top:1.5rem; }
  input,select { accent-color:var(--vui-accent); }
  .step { display:flex; flex-direction:column; justify-content:center; min-height:clamp(12rem,44vh,23rem); padding:1rem 0; border-top:1px solid var(--vui-line); }
  h4 { margin:0; font:650 1.18rem/1.5 var(--vui-font); }
  p { margin:.5rem 0 0; }
  .step p,.manual p { line-height:1.85; }
  .manual { padding:1rem 0; }
  select { max-width:100%; font:inherit; padding:.35rem; color:var(--vui-ink); background:var(--vui-paper); border:1px solid var(--vui-line-strong); }
  .values { margin-top:1rem; } summary { cursor:pointer; }
  .table-wrap { overflow:auto; } table { width:100%; border-collapse:collapse; }
  th,td { padding:.5rem; border-bottom:1px solid var(--vui-line); text-align:end; font-variant-numeric:tabular-nums; }
  th:first-child { text-align:start; } small { display:block; font-weight:normal; color:var(--vui-muted); }
  @media print {
    .story-layout { display:none; } .values { margin:0; } summary { display:none; }
    .values::details-content { display:contents; content-visibility:visible; }
    .table-wrap { overflow:visible; } tr { break-inside:avoid; }
  }
</style>
