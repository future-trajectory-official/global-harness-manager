/**
 * `record-sprint-metrics` の Estimation Accuracy ナラティブ必須要素の契約文字列を固定するテスト。
 *
 * 目的:
 * - AC3（見積精度ナラティブに内訳・決定0率・過大和の言及が入る）と D-5（過小和も含む）を、
 *   目視 grep ではなくテストで機械的に検証する。
 * - 定義・式は `metrics-guide.md` §2 を正とし、複写ではなく参照を固定する（D-9）。
 */

import { assertEquals } from "@std/assert";
import { missingStrings } from "../../../../../core/shared/validate/contract-text.ts";

/** スキル手順書 */
const SKILL_URL = new URL("../SKILL.md", import.meta.url);

/** 入力・評価様式のリファレンス */
const REFERENCE_URL = new URL("../references/reference.md", import.meta.url);

/** SKILL.md が保持すべき契約文字列 */
const SKILL_CONTRACT = [
  "Estimation Accuracy",
  "決定0率",
  "過大和",
  "過小和",
  "initial / resolved / incurred / discovered / dismissed / remaining / planned / actual",
  "metrics-guide.md",
] as const;

/** reference.md が保持すべき契約文字列 */
const REFERENCE_CONTRACT = [
  "Estimation Accuracy ナラティブの必須要素",
  "決定0率",
  "過大和",
  "過小和",
  "metrics-guide.md",
  "1024",
  "スプリントの全WP",
] as const;

/**
 * ユースケース: SKILL.md が見積精度ナラティブの必須要素を保持すること
 * 検証意図: 内訳8値・決定0率・過大和・過小和・正への参照が欠けないことを確認する
 */
Deno.test("SKILL.md がEstimation Accuracyの必須要素を保持する", async () => {
  const content = await Deno.readTextFile(SKILL_URL);
  assertEquals(
    missingStrings(content, SKILL_CONTRACT),
    [],
    "SKILL.md の契約文字列が欠落しています",
  );
});

/**
 * ユースケース: reference.md が必須要素とスコープ・文字数制限を保持すること
 * 検証意図: 決定0率・過大和・過小和、全WPスコープ、1024バイト制限への言及が欠けないことを確認する
 */
Deno.test("reference.md が補助指標の必須要素を保持する", async () => {
  const content = await Deno.readTextFile(REFERENCE_URL);
  assertEquals(
    missingStrings(content, REFERENCE_CONTRACT),
    [],
    "reference.md の契約文字列が欠落しています",
  );
});
