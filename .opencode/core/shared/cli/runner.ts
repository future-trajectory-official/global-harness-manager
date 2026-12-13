import { parseArgs } from "@std/cli/parse-args";
import type { Plan } from "../../domain/types.ts";
import { errorUtil } from "../types/error.ts";
import { readJsonFromStdin } from "../io/io.ts";

export interface RunCliOptions<T> {
  validate?: (input: T) => void;
  buildPlan: (input: T) => Plan;
  executePlan: (plan: Plan) => Promise<unknown>;
  /**
   * 出力へ併記する追加情報（任意）。未指定なら従来どおりの出力になる。
   * 例: 計画後effortの内訳と1行サマリを、dry-run と本実行の両方で残す。
   */
  describe?: (input: T) => unknown;
}

/**
 * dry-run 時の出力JSONを組み立てる。
 *
 * @param plan 実行計画
 * @param details `describe` が返した追加情報（未指定時は undefined）
 * @returns 出力用オブジェクト。`details` 未指定時は従来と同形
 */
export function buildDryRunOutput(plan: Plan, details?: unknown): unknown {
  const base = { summary: plan.summary, steps: plan.steps };
  return details === undefined ? base : { ...base, details };
}

/**
 * 本実行時の出力JSONを組み立てる。
 *
 * @param result 実行結果
 * @param details `describe` が返した追加情報（未指定時は undefined）
 * @returns 出力用オブジェクト。`details` 未指定時は実行結果そのまま
 */
export function buildExecuteOutput(result: unknown, details?: unknown): unknown {
  if (details === undefined) return result;
  if (result !== null && typeof result === "object") {
    return { ...(result as Record<string, unknown>), details };
  }
  return { result, details };
}

/**
 * stdin のJSON入力を読み、Plan を生成・実行して結果を標準出力へ書き出す。
 *
 * @param options 検証・Plan生成・実行・追加出力のフック
 */
export async function runCli<T>(options: RunCliOptions<T>): Promise<void> {
  try {
    const args = parseArgs(Deno.args, {
      boolean: ["dry-run"],
      alias: { "dry-run": "d" },
    });
    const input = await readJsonFromStdin<T>();
    options.validate?.(input);
    const plan = options.buildPlan(input);
    const details = options.describe?.(input);

    if (args["dry-run"]) {
      console.log(JSON.stringify(buildDryRunOutput(plan, details), null, 2));
    } else {
      const result = await options.executePlan(plan);
      console.log(JSON.stringify(buildExecuteOutput(result, details), null, 2));
    }
  } catch (e) {
    const err = errorUtil.toError(e);
    errorUtil.log(err);
    Deno.exit(1);
  }
}
