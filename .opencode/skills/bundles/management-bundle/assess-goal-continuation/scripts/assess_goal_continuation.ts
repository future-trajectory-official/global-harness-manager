#!/usr/bin/env -S deno run -A
import { parseArgs } from "@std/cli/parse-args";
import "../../../../../core/composition-root.ts";
import { identify, NEXT_VERSION_PLACEHOLDER } from "../../../../../core/domain/types.ts";
import type {
  ChangeReason,
  EntityScope,
  GoalStatement,
  ProductGoalIdentifier,
} from "../../../../../core/domain/types.ts";
import { productGoalUseCase } from "../../../../../core/domain/product-goal-usecase.ts";
import { executeRawPlan } from "../../../../../core/composition-root.ts";
import type { ExecutionResult, Plan, Step, StepResult } from "../../../../../core/domain/types.ts";
import { errorUtil } from "../../../../../core/harness-core.ts";

function getStepResult(
  plan: Plan,
  result: ExecutionResult,
  entity: string,
  operation: string,
): StepResult | undefined {
  const idx = plan.steps.findIndex(
    (s) => s.entity === entity && s.operation === operation,
  );
  return idx >= 0 ? result.stepResults[idx] : undefined;
}
import { readJsonFromStdin } from "../../../../../core/shared/io/io.ts";

/** ProductGoal の view 出力（node-id・本文・コメント）。 */
interface ProductGoalView {
  readonly [key: string]: unknown;
  readonly id?: string;
  readonly body?: string;
  readonly comments?: unknown;
}

/**
 * ProductGoal の Issue を view する。確認フェーズと更新フェーズで共通の取得経路。
 * @param scope - リポジトリ情報
 * @param title - ゴールのタイトル
 * @param code - Issue 番号
 * @returns view 出力（取得失敗時は undefined）
 */
async function viewProductGoal(
  scope: EntityScope,
  title: string,
  code: string,
): Promise<ProductGoalView | undefined> {
  const identifier: ProductGoalIdentifier = identify(scope, title, "pending", code);
  const viewPlan = productGoalUseCase.find(identifier);
  const viewResult = await productGoalUseCase.executePlan(viewPlan);
  return getStepResult(viewPlan, viewResult, "ProductGoal", "view")?.output as
    | ProductGoalView
    | undefined;
}

interface PivotInput {
  description: string;
  reason: string;
  code: string;
}

interface AssessGoalContinuationInput {
  title?: string;
  pivot?: PivotInput;
  scope?: EntityScope;
}

export { NEXT_VERSION_PLACEHOLDER };

/**
 * 既存コメント群から `# Version: N` の最大値を抽出する。
 * Version表記を持たないコメントは無視する。
 * @param comments - 既存コメント（body を持つ要素）
 * @returns 最大バージョン（該当が無ければ 0）
 */
export function extractMaxVersion(comments: ReadonlyArray<{ body?: string }>): number {
  let max = 0;
  for (const comment of comments) {
    // Versionコメントは先頭行が `# Version: N` である。本文中の引用・見出し・コードフェンスを拾わないため先頭行のみを厳密一致で見る。
    const firstLine = (comment.body ?? "").split("\n")[0].trim();
    const matched = /^# Version:\s*(\d+)$/.exec(firstLine);
    if (matched) {
      max = Math.max(max, Number(matched[1]));
    }
  }
  return max;
}

/**
 * view 出力から既存コメント配列を取り出す。配列でない場合は異常として扱う（無言で0件にしない）。
 * @param viewOutput - ProductGoal の view ステップ出力
 * @returns コメント配列
 */
export function readComments(viewOutput: unknown): ReadonlyArray<{ body?: string }> {
  if (!viewOutput || typeof viewOutput !== "object") {
    throw new Error("INVALID_INPUT: cannot determine next version (view output is missing)");
  }
  const comments = (viewOutput as { comments?: unknown }).comments;
  if (!Array.isArray(comments)) {
    throw new Error("INVALID_INPUT: cannot determine next version (comments is not an array)");
  }
  return comments as ReadonlyArray<{ body?: string }>;
}

/**
 * Issue 本文の履歴表（`| 日付 | バージョン | 概要 |`）から最大バージョンを抽出する。
 * 表の区切り行（`| ---- |`）や数値でない行は無視する。
 * @param body - Issue 本文
 * @returns 履歴表の最大バージョン（履歴行が無ければ 0）
 */
export function extractLastHistoryVersion(body: string | undefined): number {
  if (!body) {
    return 0;
  }
  let max = 0;
  for (const line of body.split("\n")) {
    const matched = /^\|\s*[^|]*\|\s*(\d+)\s*\|/.exec(line);
    if (matched) {
      max = Math.max(max, Number(matched[1]));
    }
  }
  return max;
}

/**
 * view 出力から次バージョンを算出する。
 *
 * 情報源は「履歴表の最大バージョン」と「Versionコメントの最大バージョン」の**大きい方**とする。
 * pivot の Plan は update（履歴行追記）→ comment の2ステップで、実行は失敗してもロールバックしないため、
 * 片方だけ成功した場合にコメントのみを情報源にすると同一バージョンの重複や欠番が起こる。
 * @param viewOutput - ProductGoal の view ステップ出力（body と comments を含む）
 * @returns 次バージョン（既存最大値+1。既存が無ければ2）
 */
export function computeNextVersion(viewOutput: unknown): number {
  const comments = readComments(viewOutput);
  const body = (viewOutput as { body?: string }).body;
  const maxExisting = Math.max(extractLastHistoryVersion(body), extractMaxVersion(comments));
  return resolveNextVersion(maxExisting);
}

/**
 * 次バージョンが既存最大値を超えていることを検証する（戻り・スキップの防止）。
 * resolveNextVersion の算出結果に対する防御的assertとして用いる。
 * @param nextVersion - 算出した次バージョン
 * @param maxExisting - 既存コメントの最大バージョン
 */
export function assertVersionIncreases(nextVersion: number, maxExisting: number): void {
  if (nextVersion <= maxExisting) {
    throw new Error(
      `INVALID_INPUT: next version (${nextVersion}) must be greater than existing max (${maxExisting})`,
    );
  }
}

/**
 * 次バージョンを解決する。初版が 1 のため、コメントが無い場合は 2 を返す。
 * 戻り値は必ず既存最大値より大きくなり、戻り・スキップは発生しない。
 * @param maxExisting - 既存コメントの最大バージョン
 * @returns 次バージョン
 */
export function resolveNextVersion(maxExisting: number): number {
  if (!Number.isInteger(maxExisting) || maxExisting < 0) {
    throw new Error(
      `INVALID_INPUT: maxExisting must be a non-negative integer (actual: ${maxExisting})`,
    );
  }
  const next = maxExisting > 0 ? maxExisting + 1 : 2;
  assertVersionIncreases(next, maxExisting);
  return next;
}

/**
 * 入力JSONのバリデーション。
 * title は任意（省略時はデフォルト値を使用）。pivot 指定時は description, reason, code も必須。
 */
export function validateInput(input: AssessGoalContinuationInput): void {
  if (input.pivot) {
    if (!input.pivot.description) {
      throw new Error("INVALID_INPUT: pivot.description is required");
    }
    if (!input.pivot.reason) {
      throw new Error("INVALID_INPUT: pivot.reason is required");
    }
    if (!input.pivot.code) {
      throw new Error("INVALID_INPUT: pivot.code is required");
    }
  }
}

/**
 * 確認フェーズ: 現在のProductGoalを検索・取得する。
 * 戻り値の code は後続の更新フェーズで使用される。
 * nextVersion は「履歴表の最大バージョン」と「Versionコメントの最大値」の大きい方+1 として算出する（AC3 / Arch M-4）。
 */
async function findProductGoal(
  scope: EntityScope,
  title: string,
): Promise<{ code: string; nextVersion: number; details: Record<string, unknown> }> {
  const searchPlan = {
    summary: "Search product goal",
    steps: [{
      entity: "ProductGoal" as const,
      operation: "search" as const,
      params: { labelType: "ProductGoal" },
    }],
  };
  const searchResult = await executeRawPlan(searchPlan);
  const searchOutput = getStepResult(searchPlan, searchResult, "ProductGoal", "search")?.output as
    | Array<{ number: number }>
    | undefined;
  const goalNumber = searchOutput?.[0]?.number;
  if (!goalNumber) {
    console.error("No ProductGoal issue found. Use set-product-goal to create one first.");
    Deno.exit(1);
  }

  const viewOutput = await viewProductGoal(scope, title, String(goalNumber));
  if (!viewOutput) {
    console.error("Failed to fetch ProductGoal issue details");
    Deno.exit(1);
  }

  const nextVersion = computeNextVersion(viewOutput);

  return { code: String(goalNumber), nextVersion, details: viewOutput };
}

/**
 * 更新フェーズ: ProductGoalをピボットする。
 * code から node-id を解決してから pivot を実行する。
 * 次バージョンは view で取得済みの既存コメントから算出する（追加API呼出なし）。
 */
async function pivotProductGoal(
  scope: EntityScope,
  title: string,
  pivot: PivotInput,
): Promise<{ nextVersion: number; result: unknown }> {
  const viewOutput = await viewProductGoal(scope, title, pivot.code);
  if (!viewOutput) {
    // 既存バージョンを確定できないまま pivot すると同一バージョンの重複（＝元の不具合）を招くため致命扱いにする。
    throw new Error(
      "INVALID_INPUT: cannot determine next version (failed to view the ProductGoal)",
    );
  }
  const nodeId = viewOutput.id ?? pivot.code;
  const nextVersion = computeNextVersion(viewOutput);

  const resolvedIdentifier: ProductGoalIdentifier = identify(
    scope,
    title,
    nodeId,
    pivot.code,
  );
  const statement: GoalStatement = { description: pivot.description };
  const reason: ChangeReason = { description: pivot.reason };

  const pivotPlan = productGoalUseCase.pivot(resolvedIdentifier, statement, reason, nextVersion);
  const result = await productGoalUseCase.executePlan(pivotPlan);
  return { nextVersion, result };
}

/**
 * dry-run 用の pivot プレビューを構築する。
 * Domain の previewPivot を用いるため、本実行と同じ Plan 構造・同じ入力検証になる。
 * @param scope - リポジトリ情報
 * @param title - ゴールのタイトル
 * @param pivot - ピボット入力
 * @returns dry-run 出力（nextVersion は実行時確定のプレースホルダ）
 */
export function buildPivotPreview(
  scope: EntityScope,
  title: string,
  pivot: PivotInput,
): { summary: string; nextVersion: string; steps: readonly Step[] } {
  const identifier: ProductGoalIdentifier = identify(scope, title, "pending", pivot.code);
  const statement: GoalStatement = { description: pivot.description };
  const reason: ChangeReason = { description: pivot.reason };
  const plan = productGoalUseCase.previewPivot(identifier, statement, reason);
  return {
    summary: plan.summary,
    nextVersion: NEXT_VERSION_PLACEHOLDER,
    steps: plan.steps,
  };
}

async function main(): Promise<void> {
  try {
    const args = parseArgs(Deno.args, {
      boolean: ["dry-run"],
      alias: { "dry-run": "d" },
    });

    const input = await readJsonFromStdin<AssessGoalContinuationInput>();
    validateInput(input);

    const scope = input.scope ?? { owner: "unknown", repository: "unknown" };
    const goalTitle = input.title ?? `Product Goal of ${scope.repository}`;

    if (!input.pivot) {
      // 確認フェーズ
      if (args["dry-run"]) {
        const combinedPlan = {
          summary: `Assess goal continuation: ${goalTitle}`,
          steps: [
            { entity: "ProductGoal", operation: "search", params: { labelType: "ProductGoal" } },
            { entity: "ProductGoal", operation: "view", params: { itemId: "<issue-number>" } },
          ],
        };
        console.log(JSON.stringify(combinedPlan, null, 2));
        return;
      }

      const result = await findProductGoal(scope, goalTitle);
      console.log(JSON.stringify(result, null, 2));
    } else {
      // 更新フェーズ
      if (args["dry-run"]) {
        // dry-run 不変条件（gh/git を呼び出さない）のため、既存コメントの取得は行わない。
        // 次バージョンは実行時に確定するため、プレビューではプレースホルダを表示する（AC3は確認フェーズが担う）。
        // Plan は Domain の previewPivot が生成する（本実行と同じ構築経路・同じ入力検証）。
        const previewInput = buildPivotPreview(scope, goalTitle, input.pivot);
        console.log(JSON.stringify(previewInput, null, 2));
        return;
      }

      const result = await pivotProductGoal(scope, goalTitle, input.pivot);
      console.log(JSON.stringify(result, null, 2));
    }
  } catch (e) {
    const err = errorUtil.toError(e);
    errorUtil.log(err);
    Deno.exit(1);
  }
}

if (import.meta.main) {
  main();
}
