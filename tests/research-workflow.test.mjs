/**
 * Checks that the plugin ships the research workflow as a loadable skill and
 * tells the model, in the always-visible system prompt, when to load it.
 *
 * Run with `node --test tests/research-workflow.test.mjs`.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as plugin from '../index.js'

/** Load the plugin and collect the skills and prompt sections it registers. */
async function loadPlugin() {
  const captured = { skills: [], sections: [] }
  const ctx = {
    sessionProjections: { register: async () => {} },
    skills: { register: skill => { captured.skills.push(skill); return () => {} } },
    systemPrompt: { section: section => { captured.sections.push(section); return () => {} } },
    tools: { register: () => () => {} },
  }
  await plugin.apply(ctx)
  return captured
}

const { skills, sections } = await loadPlugin()
const skill = skills.find(entry => entry.name === 'dsh-research-workflow')

test('the plugin registers the research workflow as a bundled skill', () => {
  assert.ok(skill, 'dsh-research-workflow must be registered')
  assert.equal(skill.source, 'bundled')
  assert.match(skill.description, /research/i)
  assert.match(skill.description, /counterevidence/i)
  // The catalog renders one line; the full procedure stays in the body.
  assert.match(skill.content, /^# リサーチ実施・検証・報告手順書/m)
  assert.ok(skill.content.length > 8_000)
})

test('the workflow keeps the required phases from request analysis to final checks', () => {
  const required = [
    '## 1. 調査の基本原則',
    '## 2. 調査全体のワークフロー',
    '## 3. Phase 1 — 調査依頼の分析',
    '## 4. Phase 2 — 提供されたURLの確認',
    '## 5. Phase 3 — Firecrawlによる情報収集',
    '## 6. Phase 4 — 情報源の評価',
    '## 7. Phase 5 — 分野別の専門調査',
    '## 8. Phase 6 — 証拠の整理',
    '## 9. Phase 7 — 反証調査',
    '## 10. Phase 8 — 分析と結論の導出',
    '## 11. Phase 9 — 報告書の作成',
    '## 12. Phase 10 — 提出前の品質検査',
    '## 13. 調査の終了条件',
    '## 14. 禁止事項',
  ]
  for (const heading of required) assert.ok(skill.content.includes(heading), `missing ${heading}`)
})

test('the workflow states the evidence, retrieval and counterevidence rules that matter', () => {
  const rules = [
    'ユーザーから提供されたURLは必ずアクセスして原文を確認する。',
    '検索結果のスニペットだけで結論を出さない。',
    '一次資料を優先する。',
    'ユーザーの仮説を支持する証拠と否定する証拠の両方を探す。',
    '事実、推論、仮説、評価、未確認事項を区別する。',
    '取得できなかった場合は、何を試し、どこまで確認できたかを明示する。',
    'firecrawl_search',
    'firecrawl_scrape',
    '証拠管理表',
    '反証と例外',
    '未確認事項',
    '最終報告',
  ]
  for (const rule of rules) assert.ok(skill.content.includes(rule), `missing rule: ${rule}`)
})

test('Firecrawl tools are described as optional per environment, never assumed to exist', () => {
  assert.match(skill.content, /呼び出し時点の利用可能なツール/)
  assert.match(skill.content, /存在しないツール名を前提にしない/)
  // Fallback retrieval stays part of the procedure when Firecrawl is unavailable.
  assert.match(skill.content, /通常のWeb検索・ページ取得/)
  assert.match(skill.content, /ブラウザによる直接確認/)
})

test('the system prompt routes research requests to the skill without embedding the whole manual', () => {
  const research = sections.find(entry => entry.name === 'web-search-report:research')
  assert.ok(research, 'web-search-report:research section must exist')
  assert.match(research.text, /dsh-research-workflow/)
  assert.match(research.text, /research/i)
  assert.match(research.text, /skill/i)
  // The trigger is a pointer; the full manual is loaded on demand.
  assert.ok(research.text.length < 1_000)
  assert.ok(!research.text.includes('## 14. 禁止事項'))
})

test('the existing answer guidance and skills remain registered', () => {
  assert.ok(skills.some(entry => entry.name === 'dsh-report-writing'))
  assert.ok(skills.some(entry => entry.name === 'dsh-report-visuals'))
  const answers = sections.find(entry => entry.name === 'web-search-report:answers')
  assert.ok(answers)
  assert.equal(answers.text, skills.find(entry => entry.name === 'dsh-report-writing').content)
})
