<script>
  import { highlight } from '../lib/highlight.js'
  import '../code-colors.css'
  let { code, language } = $props()
  const markup = $derived(highlight(code, language))
</script>

<figure>
  <figcaption>{language}</figcaption>
  <pre><code>{#if markup === null}{code}{:else}{@html markup}{/if}</code></pre>
</figure>

<style>
  figure { margin: 0; min-width: 0; border: 1px solid var(--vui-line); border-radius: 6px; }
  figcaption { padding: .35em 1em; border-bottom: 1px solid var(--vui-line); color: var(--vui-muted); font-size: .8em; }
  pre { margin: 0; padding: 1em; overflow: auto; background: var(--vui-soft); tab-size: 4; }
  @media print { pre { white-space: pre-wrap; overflow-wrap: anywhere; } }
</style>
