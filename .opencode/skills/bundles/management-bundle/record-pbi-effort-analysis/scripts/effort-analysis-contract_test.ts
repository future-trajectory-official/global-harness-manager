/**
 * `record-pbi-effort-analysis` の見積内訳提示（スキーマ非変更）の契約文字列を固定するテスト。
 *
 * 目的:
 * - AC2（initial / resolved / incurred / discovered / planned / actual の内訳を提示できる）を、
 *   目視 grep ではなくテストで機械的に検証する。
 * - D-8（dismissed / remaining を含む8値）と D-15（集計層の欠損=0）を固定する。
 */

import { assertEquals } from "@std/assert";
import { missingStrings } from "../../../../../core/shared/validate/contract-text.ts";

/** スキル手順書 */
const SKILL_URL = new URL("../SKILL.md", import.meta.url);

/** 入力・提示様式のリファレンス */
const REFERENCE_URL = new URL("../references/reference.md", import.meta.url);

/** SKILL.md が保持すべき契約文字列 */
const SKILL_CONTRACT = [
  "見積内訳",
  "resolved",
  "incurred",
  "discovered",
  "dismissed",
  "remaining",
  "WP本文",
  "スキーマは変更しない",
  "#921",
  "PBI配下",
] as const;

/** reference.md が保持すべき契約文字列 */
const REFERENCE_CONTRACT = [
  "見積内訳の提示",
  "| WP | initial | resolved | incurred | discovered | dismissed | remaining | planned | actual |",
  "WP本文",
  "1行サマリ",
  "決定ログ",
  "欠損キーを 0 として加算",
  "#921",
  "PBI配下",
] as const;

/**
 * ユースケース: SKILL.md が見積内訳の収集・提示手順を保持すること
 * 検証意図: 8値の語彙・データ源（WP本文）・スコープ・スキーマ非変更・先送り先が欠けないことを確認する
 */
Deno.test("SKILL.md が見積内訳の提示手順を保持する", async () => {
  const content = await Deno.readTextFile(SKILL_URL);
  assertEquals(
    missingStrings(content, SKILL_CONTRACT),
    [],
    "SKILL.md の契約文字列が欠落しています",
  );
});

/**
 * ユースケース: reference.md が内訳表の書式と抽出元を保持すること
 * 検証意図: 8列の表・1行サマリ/決定ログからの抽出・欠損=0の集計仕様・スコープが欠けないことを確認する
 */
Deno.test("reference.md が見積内訳の提示様式を保持する", async () => {
  const content = await Deno.readTextFile(REFERENCE_URL);
  assertEquals(
    missingStrings(content, REFERENCE_CONTRACT),
    [],
    "reference.md の契約文字列が欠落しています",
  );
});
