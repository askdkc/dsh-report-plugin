<script>
  /**
   * The legacy `wsr-workflow` block: labelled rows of steps, one highlighted.
   *
   * Kept because reports written before this renderer existed still carry it,
   * and a saved transcript should keep rendering as it did.
   */
  let { block } = $props()
</script>

<div class="vui_workflow">
  {#each block.rows as row, index (row.label + ':' + index)}
    <div class="vui_workflowRow">
      <p class="vui_workflowLabel">{row.label}</p>
      <ol class="vui_steps">
        {#each row.steps as step, stepIndex (step + ':' + stepIndex)}
          <li class:highlight={row.highlight === stepIndex + 1}>{step}</li>
        {/each}
      </ol>
    </div>
  {/each}
</div>

<style>
  .vui_workflow { padding: 12px 14px; border: 1px solid var(--vui-line); border-radius: 12px; container-type: inline-size; }
  .vui_workflowRow + .vui_workflowRow { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--vui-line); }
  .vui_workflowLabel { margin: 0; color: var(--vui-ink); font-size: 12px; font-weight: 600; }
  .vui_steps { display: flex; gap: 20px; margin: 8px 0 0; padding: 0; list-style: none; }
  .vui_steps li {
    position: relative; flex: 1 1 0; min-width: 0; padding: 5px 6px; border: 1px solid transparent;
    border-radius: 8px; background: var(--vui-soft); text-align: center; font-size: 12px; line-height: 17px;
  }
  .vui_steps li + li::before { content: '→'; position: absolute; right: 100%; width: 20px; color: var(--vui-muted); }
  .vui_steps li.highlight { border-color: var(--vui-accent); background: var(--vui-accent-soft); }
  @container (max-width: 22em) {
    .vui_steps { flex-direction: column; gap: 18px; }
    .vui_steps li + li::before { content: '↓'; right: auto; left: calc(50% - 6px); top: -20px; }
  }
</style>
