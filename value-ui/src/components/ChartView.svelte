<script>
  /**
   * An ECharts surface for one chart element.
   *
   * The component owns nothing but the canvas: it receives ready numbers and
   * text, so it can be reasoned about without the expression engine. Two
   * things it must not get wrong:
   *
   * - It disposes its instance on destroy. The sidebar can mount and unmount a
   *   report repeatedly, and a leaked instance keeps a WebGL canvas and a
   *   resize listener alive.
   * - It keeps the host theme. Colours come from CSS custom properties read at
   *   render time, so a light/dark switch repaints without a second chart.
   */
  import { onMount, onDestroy } from 'svelte'
  import { init, use } from 'echarts/core'
  import { LineChart, BarChart, PieChart } from 'echarts/charts'
  import { GridComponent, TooltipComponent, LegendComponent, TitleComponent } from 'echarts/components'
  import { CanvasRenderer } from 'echarts/renderers'

  use([LineChart, BarChart, PieChart, GridComponent, TooltipComponent, LegendComponent, TitleComponent, CanvasRenderer])

  let {
    /** @type {object} the chart element from the document */
    chart,
    /** @type {number[][]} one array of values per series */
    values,
    /** @type {(value: number) => string} formats a number for the axis and tooltip */
    format,
    /** @type {boolean} the document language is written right to left */
    rtl = false,
  } = $props()

  /** @type {HTMLDivElement} */
  let host
  /** @type {object} */
  let instance

  /** Point the chart at the host theme, in the order ECharts needs them. */
  function palette() {
    const styles = getComputedStyle(host)
    const read = (name, fallback) => styles.getPropertyValue(name).trim() || fallback
    return {
      ink: read('--vui-ink', '#1c1c1e'),
      secondary: read('--vui-muted', '#6b6b70'),
      line: read('--vui-line', '#dcdce0'),
      accent: read('--vui-accent', '#2f7d63'),
      accentSoft: read('--vui-accent-soft', 'rgba(47,125,99,.16)'),
      series: [
        read('--vui-series-1', '#2f7d63'),
        read('--vui-series-2', '#c2792a'),
        read('--vui-series-3', '#3f6fb5'),
        read('--vui-series-4', '#8a5ab0'),
        read('--vui-series-5', '#b5495b'),
        read('--vui-series-6', '#5f7a86'),
      ],
    }
  }

  /** The ECharts option for the current values. */
  function optionFor() {
    const colors = palette()
    const kind = chart.chartKind
    const axisLabel = { color: colors.secondary, fontSize: 11 }
    const axisLine = { lineStyle: { color: colors.line } }
    const seriesColors = colors.series

    if (kind === 'pie') {
      const data = chart.categories.map((name, index) => ({
        name,
        value: values[0]?.[index] ?? null,
        itemStyle: { borderColor: 'transparent', borderWidth: 0 },
      }))
      return {
        color: seriesColors,
        textStyle: { fontFamily: 'inherit' },
        tooltip: {
          trigger: 'item', renderMode: 'richText',
          formatter: (params) => `${params.name}: ${format(params.value)} (${params.percent}%)`,
        },
        legend: { bottom: 0, textStyle: { color: colors.secondary, fontSize: 11 } },
        series: [{
          type: 'pie',
          radius: ['38%', '66%'],
          center: ['50%', '44%'],
          data,
          label: { color: colors.ink, fontSize: 11, formatter: '{b}' },
          labelLine: { lineStyle: { color: colors.line } },
          itemStyle: { borderRadius: 2 },
        }],
      }
    }

    const isBar = kind === 'bar' || kind === 'stacked-bar'
    const stacked = kind === 'stacked-bar'
    return {
      color: seriesColors,
      textStyle: { fontFamily: 'inherit' },
      grid: { left: 8, right: 12, top: chart.series.length > 1 ? 34 : 12, bottom: 4, containLabel: true },
      tooltip: {
        trigger: 'axis', renderMode: 'richText',
        // Keep the tooltip readable in both themes without a second stylesheet.
        backgroundColor: colors.ink,
        borderWidth: 0,
        textStyle: { color: colors.line, fontSize: 12 },
        valueFormatter: format,
        axisPointer: { type: isBar ? 'shadow' : 'line', lineStyle: { color: colors.line } },
      },
      legend: chart.series.length > 1
        ? { top: 0, textStyle: { color: colors.secondary, fontSize: 11 }, itemGap: 12 }
        : undefined,
      xAxis: {
        type: 'category',
        data: chart.categories,
        axisLabel,
        axisLine,
        axisTick: { show: false },
        splitLine: { show: false },
        name: chart.xLabel,
        nameTextStyle: { color: colors.secondary, fontSize: 11 },
        nameLocation: 'middle',
        nameGap: 26,
      },
      yAxis: {
        type: 'value',
        axisLabel: { ...axisLabel, formatter: (value) => format(value) },
        axisLine: { show: false },
        splitLine: { lineStyle: { color: colors.line, type: 'dashed' } },
        name: chart.yLabel,
        nameTextStyle: { color: colors.secondary, fontSize: 11 },
      },
      series: chart.series.map((series, index) => ({
        name: series.name,
        type: isBar ? 'bar' : 'line',
        stack: stacked ? 'total' : undefined,
        barMaxWidth: 34,
        smooth: false,
        showSymbol: chart.categories.length <= 14,
        symbolSize: 5,
        lineStyle: { width: 2 },
        itemStyle: isBar && stacked ? { borderWidth: 0 } : undefined,
        areaStyle: kind === 'area' ? { opacity: 0.18, color: seriesColors[index % seriesColors.length] } : undefined,
        emphasis: { focus: 'series' },
        data: values[index] ?? [],
      })),
    }
  }

  /** Draw once; called on mount and whenever the numbers or the theme change. */
  function render() {
    if (instance === undefined) return
    instance.setOption({ ...optionFor(), animation: false }, { notMerge: true })
    instance.resize()
  }

  onMount(() => {
    instance = init(host, undefined, { renderer: 'canvas' })
    render()
    // The pane can be resized without a window resize, e.g. the reader opening.
    const observer = new ResizeObserver(() => { instance?.resize() })
    observer.observe(host)
    // A colour-scheme switch changes the CSS values, not the props.
    const scheme = window.matchMedia('(prefers-color-scheme: dark)')
    const onScheme = () => { render() }
    scheme.addEventListener('change', onScheme)
    const themeWatcher = new MutationObserver(() => { render() })
    themeWatcher.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] })
    return () => {
      observer.disconnect()
      scheme.removeEventListener('change', onScheme)
      themeWatcher.disconnect()
    }
  })

  // Re-draw when the document's own values change.
  $effect(() => {
    // Touch the reactive inputs so the effect tracks them.
    void values
    void chart
    render()
  })

  onDestroy(() => {
    instance?.dispose()
    instance = undefined
  })
</script>

<figure class="vui_chartFrame" dir={rtl ? 'rtl' : 'ltr'}>
  {#if chart.title}
    <figcaption class="vui_chartTitle">{chart.title}</figcaption>
  {/if}
  <div class="vui_chartCanvas" bind:this={host} role="img"
    aria-label="{chart.title ?? 'グラフ'}: {chart.series.map(series => series.name).join('、')}">
  </div>
  <!-- The same numbers as text: a chart alone is not readable by a screen
       reader, and this is also what a printed page needs. -->
  <details class="vui_chartTable">
    <summary>数値で見る</summary>
    <div class="vui_tableScroll">
      <table>
        <thead>
          <tr>
            <th scope="col">{chart.xLabel ?? ''}</th>
            {#each chart.series as series (series.name)}
              <th scope="col">{series.name}</th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each chart.categories as category, index (category + index)}
            <tr>
              <th scope="row">{category}</th>
              {#each chart.series as series, seriesIndex (series.name)}
                <td>{format(values[seriesIndex]?.[index])}</td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </details>
</figure>

<style>
  @media print {
    .vui_chartTable::details-content { display: contents; content-visibility: visible; }
    .vui_chartTable summary { display: none; }
    .vui_tableScroll { overflow: visible; }
    .vui_chartTable :is(th, td) { white-space: normal; }
  }
  .vui_chartFrame { margin: 0; }
  .vui_chartTitle { margin-bottom: 6px; color: var(--vui-ink); font-size: 13px; font-weight: 600; }
  .vui_chartCanvas { width: 100%; height: 240px; }
  .vui_chartTable { margin-top: 6px; color: var(--vui-muted); font-size: 12px; }
  .vui_chartTable summary { width: fit-content; cursor: pointer; padding: 2px 10px; border: 1px solid var(--vui-line); border-radius: 999px; }
  .vui_tableScroll { overflow-x: auto; margin-top: 6px; }
  table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  th, td { padding: 4px 8px; text-align: end; border-bottom: 1px solid var(--vui-line); white-space: nowrap; }
  th:first-child, td:first-child { text-align: start; }
  thead th { color: var(--vui-muted); font-weight: 500; }
  tbody th { font-weight: 400; }
</style>
