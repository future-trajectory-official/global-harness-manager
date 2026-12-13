/**
 * `record-work-package-effort` の決定内訳記録（新単位）の契約文字列を固定するテスト。
 *
 * 目的:
 * - AC1（resolved / incurred / discovered の文章記録手順と様式）を、目視 grep ではなく
 *   テストで機械的に検証する。
 * - 記法の正は `effort-metrics-guide.md` §3 とし、複写ではなく参照を固定する。
 * - #921 の移行アンカーとなる1行サマリ・決定ログの様式が消えないよう、正の側で凍結する。
 */

import { assert, assertEquals } from "@std/assert";
import { missingStrings } from "../../../../../core/shared/validate/contract-text.ts";

/** スキル手順書 */
const SKILL_URL = new URL("../SKILL.md", import.meta.url);

/** 入力様式・カウント範囲のリファレンス */
const REFERENCE_URL = new URL("../references/reference.md", import.meta.url);

/** 記法の正 */
const GUIDE_URL = new URL("../../../../../guides/effort-metrics-guide.md", import.meta.url);

/** SKILL.md が保持すべき契約文字列 */
const SKILL_CONTRACT = [
  "決定の内訳",
  "resolved",
  "incurred",
  "discovered",
  "dismissed",
  "remaining = initial − resolved + incurred + discovered − dismissed",
  "actual = resolved + resolved_impl",
  "initial に含まれる項目の部分集合",
  "Effort の単位に数えない",
  "再開",
  "適用開始",
] as const;

/** reference.md が保持すべき契約文字列 */
const REFERENCE_CONTRACT = [
  "記録先",
  "WP本文",
  "effort-reestimate.md",
  "effort-metrics-guide.md",
  "実際の決定数",
] as const;

/** `effort-metrics-guide.md` §3 が保持すべき記法（#921 の移行アンカー） */
const GUIDE_CONTRACT = [
  "WP #<番号>: initial <a> − resolved <b> + incurred <c> + discovered <d> − dismissed <e> = remaining <f>",
  "→ planned <g>（= resolved <b> + remaining <f>） → actual <h>（= resolved <b> + 実装 <i>）",
  "| # | WP | 日時 | 発生源 | 未決事項 | 選択肢 | 決定 | 根拠 | 決定者 |",
] as const;

/**
 * ユースケース: SKILL.md が決定内訳の記録手順を保持すること
 * 検証意図: 新単位の数量・再導出式・dismissed の制約・介入の扱い・適用開始の一般則が欠けないことを確認する
 */
Deno.test("SKILL.md が決定内訳の記録手順を保持する", async () => {
  const content = await Deno.readTextFile(SKILL_URL);
  assertEquals(
    missingStrings(content, SKILL_CONTRACT),
    [],
    "SKILL.md の契約文字列が欠落しています",
  );
});

/**
 * ユースケース: reference.md が記録先と正への参照を保持すること
 * 検証意図: WP本文への転記・正（guide/§4.4）へのリンク・実績の意味が欠けないことを確認する
 */
Deno.test("reference.md が記録先と正への参照を保持する", async () => {
  const content = await Deno.readTextFile(REFERENCE_URL);
  assertEquals(
    missingStrings(content, REFERENCE_CONTRACT),
    [],
    "reference.md の契約文字列が欠落しています",
  );
});

/**
 * ユースケース: 記法の正（effort-metrics-guide.md §3）が1行サマリと決定ログを保持すること
 * 検証意図: #921 の抽出元となる様式が正の側で凍結され、スキル側の複写に依存しないことを確認する
 */
Deno.test("effort-metrics-guide.md が1行サマリと決定ログの様式を保持する", async () => {
  const content = await Deno.readTextFile(GUIDE_URL);
  assertEquals(
    missingStrings(content, GUIDE_CONTRACT),
    [],
    "effort-metrics-guide.md の記法が欠落しています",
  );
});

/**
 * ユースケース: §10 の未移行文書一覧に移行済みスキルが残っていないこと
 * 検証意図: 配布ゲートの誤判定（実装済みなのに未移行と表示）を防ぐ
 */
Deno.test("effort-metrics-guide.md §10 に移行済みの自スキルが残っていない", async () => {
  const content = await Deno.readTextFile(GUIDE_URL);
  assert(
    !content.includes("record-work-package-effort/references/reference.md"),
    "§10 の未移行文書一覧に record-work-package-effort が残っています",
  );
});
