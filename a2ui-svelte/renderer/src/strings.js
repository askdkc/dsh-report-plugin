/** Renderer UI copy. Catalog validation messages come from the agent's checks. */
const EN = {
  sending: 'Sending…',
  sent: 'Sent to the chat',
  sendFailed: 'Could not send the action',
  close: 'Close',
  filter: 'Filter options',
  dialog: 'Dialog',
  problems: 'This a2ui block has problems',
  invalidUrl: 'Only http and https links can be opened',
  empty: 'This A2UI surface has no root component yet',
  noMatches: 'No matching options',
  imageUnavailable: 'Image unavailable',
  value: 'Value',
}

const JA = {
  sending: '送信中…',
  sent: 'チャットへ送信しました',
  sendFailed: 'アクションを送信できませんでした',
  close: '閉じる',
  filter: '選択肢を絞り込む',
  dialog: 'ダイアログ',
  problems: 'この a2ui ブロックには問題があります',
  invalidUrl: '開けるリンクは http と https だけです',
  empty: 'この A2UI サーフェスにはまだルートコンポーネントがありません',
  noMatches: '一致する選択肢はありません',
  imageUnavailable: '画像を表示できません',
  value: '値',
}

/**
 * Pick the UI dictionary for a language tag.
 * @param {string | undefined} locale - BCP 47 tag such as `ja` or `en-US`.
 */
export function stringsFor(locale) {
  return typeof locale === 'string' && locale.toLowerCase().startsWith('ja') ? JA : EN
}
