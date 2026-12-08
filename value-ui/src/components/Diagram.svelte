<script>
  /**
   * An architecture diagram, drawn as SVG.
   *
   * Structure is what a diagram is for, so this is deliberately not a chart.
   * `group` bands the nodes into rows (a layer, a tier, a host), and edges are
   * drawn between node centres. The SVG scales from its viewBox, so one layout
   * reads at 300px in the sidebar and at 760px in the reader.
   */
  let {
    /** @type {object} the diagram element */
    diagram,
    /** @type {boolean} the document is written right to left */
    rtl = false,
  } = $props()

  /** Node box size, in diagram units. */
  const NODE_WIDTH = 136
  const NODE_HEIGHT = 54
  const GAP_X = 30
  const GAP_Y = 28
  const PAD = 10

  /** @type {HTMLDivElement} */
  let host
  /** @type {number} the width the diagram has to work with. */
  let width = $state(0)

  /**
   * The nodes grouped into bands: one band per `group`, in first-seen order, and
   * one unnamed band when the document declares no groups.
   */
  const bands = $derived.by(() => {
    const ordered = []
    const byName = new Map()
    for (const node of diagram.nodes) {
      const name = node.group ?? ''
      let band = byName.get(name)
      if (band === undefined) {
        band = { name, nodes: [] }
        byName.set(name, band)
        ordered.push(band)
      }
      band.nodes.push(node)
    }
    return ordered
  })

  /**
   * Where each node sits.
   *
   * A vertical diagram reads top to bottom, so its bands are columns; a
   * horizontal one reads left to right, so its bands are rows. Either way the
   * grid is `columns × bands` and every node gets a cell.
   */
  const layout = $derived.by(() => {
    const positions = new Map()
    const vertical = diagram.direction === 'vertical'
    for (const [bandIndex, band] of bands.entries()) {
      for (const [index, node] of band.nodes.entries()) {
        const column = vertical ? bandIndex : index
        const row = vertical ? index : bandIndex
        positions.set(node.id, {
          x: PAD + column * (NODE_WIDTH + GAP_X),
          y: PAD + row * (NODE_HEIGHT + GAP_Y),
        })
      }
    }
    return positions
  })

  /** The grid the viewBox covers. */
  const grid = $derived.by(() => {
    const vertical = diagram.direction === 'vertical'
    const columns = vertical ? bands.length : Math.max(1, ...bands.map(band => band.nodes.length))
    const rows = vertical ? Math.max(1, ...bands.map(band => band.nodes.length)) : bands.length
    return {
      columns,
      rows,
      width: PAD * 2 + columns * NODE_WIDTH + (columns - 1) * GAP_X,
      height: PAD * 2 + rows * NODE_HEIGHT + (rows - 1) * GAP_Y,
    }
  })

  /** The centre of a node's box, for edge endpoints. */
  function centreOf(id) {
    const position = layout.get(id)
    if (position === undefined) return undefined
    return { x: position.x + NODE_WIDTH / 2, y: position.y + NODE_HEIGHT / 2 }
  }
</script>

<div class="vui_diagramFrame" bind:this={host} bind:clientWidth={width} dir={rtl ? 'rtl' : 'ltr'}>
  {#if diagram.title}
    <p class="vui_diagramTitle">{diagram.title}</p>
  {/if}
  <svg
    class="vui_diagram"
    viewBox="0 0 {grid.width} {grid.height}"
    style="width: 100%; max-width: {grid.width}px; height: auto;"
    role="img"
    aria-label="{diagram.title ?? '構成図'}: {diagram.nodes.map(node => node.label).join('、')}"
  >
    <defs>
      <marker id="vui-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" class="vui_arrowHead" />
      </marker>
    </defs>
    {#each diagram.edges as edge, index (edge.from + '->' + edge.to + ':' + index)}
      {@const from = centreOf(edge.from)}
      {@const to = centreOf(edge.to)}
      {#if from !== undefined && to !== undefined}
        <line class="vui_edge" x1={from.x} y1={from.y} x2={to.x} y2={to.y} marker-end="url(#vui-arrow)" />
      {/if}
    {/each}
    {#each diagram.nodes as node (node.id)}
      {@const position = layout.get(node.id)}
      {#if position !== undefined}
        <g transform="translate({position.x},{position.y})">
          <rect class="vui_node" width={NODE_WIDTH} height={NODE_HEIGHT} rx="9" />
          <text class="vui_nodeLabel" x={NODE_WIDTH / 2} y={node.detail ? NODE_HEIGHT / 2 - 2 : NODE_HEIGHT / 2 + 4} text-anchor="middle">{node.label}</text>
          {#if node.detail}
            <text class="vui_nodeDetail" x={NODE_WIDTH / 2} y={NODE_HEIGHT / 2 + 14} text-anchor="middle">{node.detail}</text>
          {/if}
        </g>
      {/if}
    {/each}
  </svg>
</div>

<style>
  .vui_diagramFrame { min-width: 0; }
  .vui_diagramTitle { margin: 0 0 6px; color: var(--vui-ink); font-size: 13px; font-weight: 600; }
  .vui_diagram { display: block; }
  .vui_edge { stroke: var(--vui-line-strong); stroke-width: 1.25; }
  .vui_arrowHead { fill: var(--vui-line-strong); }
  .vui_node { fill: var(--vui-paper); stroke: var(--vui-line-strong); stroke-width: 1; }
  .vui_nodeLabel { fill: var(--vui-ink); font-size: 12px; font-weight: 600; }
  .vui_nodeDetail { fill: var(--vui-muted); font-size: 10px; }
</style>
