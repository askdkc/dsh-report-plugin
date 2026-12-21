<script>
  let { steps, locale } = $props()
  let position = $state(0)
  let playing = $state(false)
  const labels = $derived(locale.startsWith('ja') ? ['前へ', '再生', '一時停止', '次へ']
    : locale.startsWith('zh') ? ['上一步', '播放', '暂停', '下一步'] : ['Previous', 'Play', 'Pause', 'Next'])

  function move(next) {
    playing = false
    position = next
  }
  function toggle() {
    if (position >= steps.length - 1) position = 0
    playing = !playing
  }
  $effect(() => {
    if (!playing) return
    const next = position + 1
    const timer = setTimeout(() => {
      position = next
      if (next >= steps.length - 1) playing = false
    }, 1500)
    return () => clearTimeout(timer)
  })
</script>

<div class="sequence">
  <div class="controls">
    <button disabled={position === 0} onclick={() => move(position - 1)}>{labels[0]}</button>
    <button onclick={toggle}>{playing ? labels[2] : labels[1]}</button>
    <button disabled={position >= steps.length - 1} onclick={() => move(position + 1)}>{labels[3]}</button>
    <output>{position + 1} / {steps.length}</output>
  </div>
  <ol>
    {#each steps as step, index}
      <li aria-current={position === index ? 'step' : undefined}>
        <strong>{step.label}</strong><p>{step.detail}</p>
      </li>
    {/each}
  </ol>
</div>

<style>
  .controls { display: flex; align-items: center; flex-wrap: wrap; gap: .45em; }
  button { padding: .3em .8em; border: 1px solid var(--vui-line-strong); border-radius: .4em; background: var(--vui-paper); color: inherit; cursor: pointer; }
  button:disabled { opacity: .5; cursor: default; }
  output { margin-inline-start: auto; font-variant-numeric: tabular-nums; }
  ol { margin: .6em 0 0; padding-inline-start: 2em; }
  li { padding: .45em .7em; border-inline-start: .2em solid var(--vui-line); }
  li[aria-current] { border-color: var(--vui-accent); background: var(--vui-accent-soft); }
  li p { margin: .1em 0; color: var(--vui-muted); }
  @media (prefers-reduced-motion: no-preference) { li { transition: background-color .3s, border-color .3s; } }
  @media print { .controls { display: none; } li[aria-current] { background: none; border-color: var(--vui-line); } li { break-inside: avoid; } }
</style>
