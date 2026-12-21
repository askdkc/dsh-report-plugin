<script>
  // Adapted from The Pudding's Scrolly.svelte (403ce150), MIT.
  // Observe one narrative at a time; release observers when a DSH pane closes.
  let { children, onchange, count } = $props()
  let container = $state()
  $effect(() => {
    if (!container || !count) return
    const nodes = [...container.children]
    const ratios = nodes.map(() => 0)
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) ratios[nodes.indexOf(entry.target)] = entry.intersectionRatio
      const largest = Math.max(...ratios)
      if (largest > 0) onchange(ratios.indexOf(largest))
    }, { threshold: Array.from({ length: 51 }, (_, index) => index / 50) })
    nodes.forEach(node => observer.observe(node))
    return () => observer.disconnect()
  })
</script>

<div bind:this={container}>{@render children()}</div>
