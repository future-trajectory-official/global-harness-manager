/**
 * 契約文字列テストの共通ヘルパー。
 *
 * スキルの SKILL.md / references が保持すべき契約文字列を機械的に検証する。
 * `deno fmt` の折返しで grep が空振りする事案を避けるため、比較前に空白を正規化する。
 */

/**
 * 空白（改行・インデント含む）を1スペースへ畳む。
 *
 * @param text 対象テキスト
 * @returns 正規化後のテキスト
 */
export function normalize(text: string): string {
  return text.replace(/\s+/g, " ");
}

/**
 * 必須文字列のうち、正規化後に本文へ含まれないものを列挙する。
 *
 * @param content 検証対象の全文
 * @param required 必須文字列の一覧
 * @returns 欠落している文字列の一覧（空配列なら充足）
 */
export function missingStrings(content: string, required: readonly string[]): string[] {
  const text = normalize(content);
  return required.filter((item) => !text.includes(normalize(item)));
}
