import { assertEquals } from "@std/assert";
import type { Plan } from "../../domain/types.ts";
import { buildDryRunOutput, buildExecuteOutput } from "./runner.ts";

/** テスト用の最小 Plan。 */
const PLAN: Plan = {
  summary: "Summary",
  steps: [{ entity: "WorkPackage", operation: "view", params: {} }],
};

/**
 * ユースケース: describe 未指定時の dry-run 出力が従来と同形であること
 * 検証意図: summary と steps のみを含み、details キーを持たない
 */
Deno.test("buildDryRunOutput - keeps legacy shape without details", () => {
  const output = buildDryRunOutput(PLAN) as Record<string, unknown>;
  assertEquals(Object.keys(output).sort(), ["steps", "summary"]);
  assertEquals(output.summary, "Summary");
});

/**
 * ユースケース: describe 指定時の dry-run 出力に details が併記されること
 * 検証意図: summary / steps を保ったまま details が追加される
 */
Deno.test("buildDryRunOutput - appends details when provided", () => {
  const output = buildDryRunOutput(PLAN, { planned: 2 }) as Record<string, unknown>;
  assertEquals(output.summary, "Summary");
  assertEquals(output.details, { planned: 2 });
});

/**
 * ユースケース: describe 未指定時の本実行出力が実行結果そのままであること
 * 検証意図: ラップされず、元のキー構成が保たれる
 */
Deno.test("buildExecuteOutput - returns result as-is without details", () => {
  const result = { stepResults: [{ operation: "op", success: true }] };
  assertEquals(buildExecuteOutput(result), result);
});

/**
 * ユースケース: describe 指定時の本実行出力に details が併記されること
 * 検証意図: 実行結果のキーを保ったまま details が追加される
 */
Deno.test("buildExecuteOutput - merges details into object result", () => {
  const output = buildExecuteOutput({ stepResults: [] }, { planned: 2 }) as Record<string, unknown>;
  assertEquals(output.stepResults, []);
  assertEquals(output.details, { planned: 2 });
});

/**
 * ユースケース: 実行結果がオブジェクトでない場合も details を失わないこと
 * 検証意図: result キーで包んで details と併記する
 */
Deno.test("buildExecuteOutput - wraps primitive result with details", () => {
  assertEquals(buildExecuteOutput("ok", { planned: 2 }), {
    result: "ok",
    details: { planned: 2 },
  });
});
