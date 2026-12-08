<script>
  /**
   * A table whose cells are calculated.
   *
   * With `categories`, each row binds `x` to that category's index, so a
   * cumulative schedule is one expression per column. Without them, the table is
   * a single summary row, which is what a comparison of two totals needs.
   */
  let {
    /** @type {object} the table element */
    table,
    /** @type {(column: object, row: number) => {value?: number, problem?: string}} */
    cell,
    /** @type {(value: number, shape: object) => string} */
    format,
  } = $props()
</script>

{#if table.title}
  <p class="vui_tableTitle">{table.title}</p>
{/if}
<div class="vui_tableScroll">
  <table>
    <thead>
      <tr>
        {#if table.categories}
          <th scope="col"></th>
        {/if}
        {#each table.columns as column (column.name)}
          <th scope="col">{column.name}</th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#if table.categories}
        {#each table.categories as category, index (category)}
          <tr>
            <th scope="row">{category}</th>
            {#each table.columns as column (column.name)}
              {@const outcome = cell(column, index)}
              <td class:problem={outcome.problem !== undefined}>
                {outcome.problem === undefined ? format(outcome.value ?? 0, column.shape) : '—'}
              </td>
            {/each}
          </tr>
        {/each}
      {:else}
        <tr>
          {#each table.columns as column (column.name)}
            {@const outcome = cell(column, 0)}
            <td class:problem={outcome.problem !== undefined}>
              {outcome.problem === undefined ? format(outcome.value ?? 0, column.shape) : '—'}
            </td>
          {/each}
        </tr>
      {/if}
    </tbody>
  </table>
</div>

<style>
  .vui_tableTitle { margin: 0 0 6px; color: var(--vui-ink); font-size: 13px; font-weight: 600; }
  .vui_tableScroll { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
  th, td { padding: 6px 10px; text-align: end; border-bottom: 1px solid var(--vui-line); white-space: nowrap; }
  th:first-child { text-align: start; }
  thead th { color: var(--vui-muted); font-weight: 500; font-size: 12px; }
  tbody th { color: var(--vui-ink); font-weight: 500; }
  tbody tr:last-child :is(th, td) { border-bottom: 0; }
  td.problem { color: var(--vui-warn); }
</style>
