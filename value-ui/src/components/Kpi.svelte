<script>
  /**
   * One headline number.
   *
   * A KPI is the one place a number is allowed to be large, so the emphasis is
   * explicit in the document (`primary` / `secondary`) rather than implied by
   * order. A missing value shows the reason, never a zero: a report that
   * silently prints 0 for a failed calculation is worse than one that admits it.
   */
  let {
    /** @type {object} the kpi element */
    kpi,
    /** @type {{value?: number, problem?: string}} the calculated outcome */
    outcome,
    /** @type {(value: number) => string} formats the headline number */
    format,
    /** @type {{value?: number, problem?: string}|undefined} the comparison outcome */
    comparison,
    /** @type {(value: number) => string} formats the comparison number */
    formatComparison,
  } = $props()
</script>

<div class="vui_kpi" data-emphasis={kpi.emphasis}>
  <p class="vui_kpiLabel">{kpi.label}</p>
  {#if outcome.problem}
    <p class="vui_kpiProblem">算出できません</p>
    <p class="vui_kpiReason">{outcome.problem}</p>
  {:else}
    <p class="vui_kpiValue">{format(outcome.value ?? 0)}</p>
  {/if}
  {#if comparison !== undefined && kpi.comparisonLabel !== undefined}
    {#if comparison.problem}
      <p class="vui_kpiCompare">{kpi.comparisonLabel}: 算出できません</p>
    {:else}
      <p class="vui_kpiCompare">
        <span class="vui_kpiCompareValue">{formatComparison(comparison.value ?? 0)}</span>
        {kpi.comparisonLabel}
      </p>
    {/if}
  {/if}
</div>

<style>
  .vui_kpi { min-width: 0; padding: 12px 14px; border: 1px solid var(--vui-line); border-radius: 12px; background: var(--vui-paper); }
  .vui_kpi[data-emphasis='primary'] { border-color: var(--vui-accent); background: var(--vui-accent-soft); }
  .vui_kpiLabel { margin: 0; color: var(--vui-muted); font-size: 12px; line-height: 18px; }
  .vui_kpiValue {
    margin: 2px 0 0; color: var(--vui-ink); font-size: 24px; font-weight: 650; line-height: 1.25;
    font-variant-numeric: tabular-nums; letter-spacing: -0.01em; overflow-wrap: anywhere;
  }
  .vui_kpi[data-emphasis='primary'] .vui_kpiValue { font-size: 30px; }
  .vui_kpiProblem { margin: 2px 0 0; color: var(--vui-warn); font-size: 20px; font-weight: 600; }
  .vui_kpiReason { margin: 2px 0 0; color: var(--vui-muted); font-size: 11px; line-height: 15px; }
  .vui_kpiCompare { display: flex; gap: 6px; align-items: baseline; margin: 4px 0 0; color: var(--vui-muted); font-size: 11px; }
  .vui_kpiCompareValue { color: var(--vui-ink); font-variant-numeric: tabular-nums; font-weight: 600; }
</style>
