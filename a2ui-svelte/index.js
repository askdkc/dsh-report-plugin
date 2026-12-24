/**
 * Host half of `@local/a2ui-svelte`.
 *
 * Registers the usage skill for agents and a short pointer in the system
 * prompt. Rendering itself is client-side: `./client` registers the `a2ui`
 * Markdown fence layer and ships the Svelte renderer built into
 * `dist/client.js`. See README.md for the payload contract.
 */
import { readFile } from 'node:fs/promises'

const SKILL_NAME = 'a2ui-svelte'

const POINTER = [
  'Interactive chat replies (A2UI): when a reply benefits from a structured or interactive interface — a card, form, choice picker, slider or small calculator — load the `a2ui-svelte` skill and follow it to emit a fenced `a2ui` block. Ordinary prose needs no a2ui block.',
  'When a user message reports an A2UI action from a block above, treat it as the user operating that interface and answer or emit an updated `a2ui` block.',
].join(' ')

export const inject = ['skills', 'systemPrompt']

/**
 * Register the bundled skill and its routing pointer on the plugin fiber.
 * @param {object} ctx - owning plugin context.
 */
export async function apply(ctx) {
  const markdown = await readFile(new URL('./skills/a2ui-svelte/SKILL.md', import.meta.url), 'utf8')
  const match = /^---\nname: [^\n]+\ndescription: ([^\n]+)\n---\n([\s\S]+)$/u.exec(markdown)
  if (!match) throw new Error('a2ui-svelte: skills/a2ui-svelte/SKILL.md has no front matter')
  ctx.skills.register({ name: SKILL_NAME, description: match[1], content: match[2], source: 'bundled' })
  ctx.systemPrompt.section({ name: 'a2ui-svelte:pointer', order: 210, text: POINTER })
}
