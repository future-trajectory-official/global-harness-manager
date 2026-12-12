/**
 * `session-planning` スキルの契約文字列（再導出式・保存先規約・記法）を機械的に固定するテスト。
 *
 * 目的:
 * - 手動 grep による AC 検証は「式の符号を壊しても検出できない」脆弱性を持つため、
 *   式・許容記述・保存先をテストで固定し、回帰を検知する。
 * - `deno fmt` の折返しで grep が空振りする事案を避けるため、比較前に空白を正規化する。
 */

import { assert, assertEquals } from "@std/assert";

/** スキル手順書 */
const SKILL_URL = new URL("../SKILL.md", import.meta.url);

/** 再導出の手順・様式リファレンス */
const REESTIMATE_URL = new URL("../references/effort-reestimate.md", import.meta.url);

/** 実装計画テンプレート */
const PLAN_TEMPLATE_URL = new URL("../assets/implementation_plan_template.md", import.meta.url);

/** 計画後見積節の見出し（テンプレート・手順書・リファレンスで一致させる） */
const PLANNED_EFFORT_HEADING_TEXT = "計画後見積（再導出）";

/** SKILL.md が保持すべき契約文字列 */
const SKILL_CONTRACT = [
  "remaining = initial − resolved + incurred + discovered − dismissed",
  "planned = resolved + remaining",
  "planned < initial",
  "Decision Deficit Map",
  "暫定",
  "Step 6-4",
] as const;

/** effort-reestimate.md が保持すべき契約文字列 */
const REESTIMATE_CONTRACT = [
  "remaining = initial − resolved + incurred + discovered − dismissed",
  "planned = resolved + remaining",
  "planned < initial",
  ".local/notes/decision-deficit-map-pbi-<PBI番号>.md",
  "PBI完了時に削除",
  "| # | WP | 日時 | 発生源 | 未決事項 | 選択肢 | 決定 | 根拠 | 決定者 |",
] as const;

/**
 * 空白（改行・インデント含む）を1スペースへ畳む。
 * @param text 対象テキスト
 * @returns 正規化後のテキスト
 */
function normalize(text: string): string {
  return text.replace(/\s+/g, " ");
}

/**
 * 必須文字列のうち、正規化後に本文へ含まれないものを列挙する。
 * @param content 検証対象の全文
 * @param required 必須文字列の一覧
 * @returns 欠落している文字列の一覧（空配列なら充足）
 */
function missingStrings(content: string, required: readonly string[]): string[] {
  const text = normalize(content);
  return required.filter((item) => !text.includes(normalize(item)));
}

/**
 * ユースケース: SKILL.md が減算再見積の手順を保持すること
 * 検証意図: 再導出式・`planned < initial` の許容・未決事項マップ入力・暫定値の明示が欠けないことを確認する
 */
Deno.test("SKILL.md が再導出式と許容記述を保持する", async () => {
  const content = await Deno.readTextFile(SKILL_URL);
  assertEquals(
    missingStrings(content, SKILL_CONTRACT),
    [],
    "SKILL.md の契約文字列が欠落しています",
  );
});

/**
 * ユースケース: effort-reestimate.md が保存先規約と記法を保持すること
 * 検証意図: 保存先（`.local/notes/` とPBI完了時削除）・決定ログの列構成・`planned < initial` の許容を確認する
 */
Deno.test("effort-reestimate.md が保存先規約と記法を保持する", async () => {
  const content = await Deno.readTextFile(REESTIMATE_URL);
  assertEquals(
    missingStrings(content, REESTIMATE_CONTRACT),
    [],
    "effort-reestimate.md の契約文字列が欠落しています",
  );
});

/**
 * ユースケース: 計画後見積節の見出しが3ファイルで一致すること
 * 検証意図: テンプレートの H2 見出しと、手順書・リファレンスの参照名が同時に改名されることを強制する
 */
Deno.test("計画後見積節の見出しがテンプレートと参照側で一致する", async () => {
  const [template, skill, reestimate] = await Promise.all([
    Deno.readTextFile(PLAN_TEMPLATE_URL),
    Deno.readTextFile(SKILL_URL),
    Deno.readTextFile(REESTIMATE_URL),
  ]);

  const headingLine = `## ${PLANNED_EFFORT_HEADING_TEXT}`;
  assert(
    template.split("\n").some((line) => line.trimEnd() === headingLine),
    `テンプレートに行頭一致の H2 見出しがありません: ${headingLine}`,
  );
  assert(skill.includes(PLANNED_EFFORT_HEADING_TEXT), "SKILL.md が節名を参照していません");
  assert(
    reestimate.includes(PLANNED_EFFORT_HEADING_TEXT),
    "effort-reestimate.md が節名を参照していません",
  );
});

/**
 * ユースケース: 契約文字列の検証が空洞化していないこと
 * 検証意図: 式の符号を反転させた入力を不合格にできる（単なる存在確認に留まらない）ことを確認する
 */
Deno.test("契約文字列の検証が改変を検知できる", async () => {
  const content = await Deno.readTextFile(SKILL_URL);
  const mutated = content.replace(
    "initial − resolved",
    "initial + resolved",
  );
  assert(mutated !== content, "改変対象の文字列が見つかりません（契約文字列が変わりました）");
  assert(
    missingStrings(mutated, SKILL_CONTRACT).length > 0,
    "式の符号を反転した SKILL.md が合格してしまいました",
  );
});
