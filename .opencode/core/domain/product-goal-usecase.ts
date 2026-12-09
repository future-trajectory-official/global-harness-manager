import type { ExecutionResult, Plan, Step, StepResult } from "./types.ts";
import type { ChangeReason, GoalStatement, ProductGoalIdentifier, VersionLabel } from "./types.ts";
import { NEXT_VERSION_PLACEHOLDER } from "./types.ts";
import type { PlanGateway } from "./plan-gateway.ts";
import { executePlan as _executePlan } from "./plan-executor.ts";
import {
  assertIdDefined,
  assertNextVersion,
  assertReferenceDefined,
  assertStringNonEmpty,
  assertTitleNonEmpty,
} from "./validation.ts";

let _gateway: PlanGateway | undefined;

export function initProductGoalUseCase(gateway: PlanGateway): void {
  _gateway = gateway;
}

function scopeStep(identifier: ProductGoalIdentifier): Step {
  return { entity: "Scope", operation: "resolve", params: { ...identifier.scope } };
}

function formatDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Body: 変更履歴テーブル（初版概要は固定文） */
export function formatGoalBody(version: number, _statement: GoalStatement): string {
  const lines: string[] = [];
  lines.push("## History");
  lines.push("");
  lines.push("| 日付 | バージョン | 概要 |");
  lines.push("| ---- | ---------- | ---- |");
  lines.push(`| ${formatDate()} | ${version} | プロジェクト開始 |`);
  return lines.join("\n");
}

/** Body: pivot時の変更履歴追記行。version は dry-run プレビュー時のみ文字列（プレースホルダ）を許容する。 */
export function formatGoalHistoryLine(version: VersionLabel, reason: string): string {
  return `| ${formatDate()} | ${version} | ${reason} |\n`;
}

/** Comment: バージョン管理された本文（L2準拠）。version は dry-run プレビュー時のみ文字列を許容する。 */
export function formatGoalComment(statement: GoalStatement, version: VersionLabel): string {
  const lines: string[] = [];
  lines.push(`# Version: ${version}`);
  lines.push("");
  lines.push("## Goal");
  lines.push("");
  lines.push(statement.description);
  return lines.join("\n");
}

/**
 * pivot / previewPivot の任意オプション。
 *
 * - `renameTitle`: update ステップへ `title` を含めるか。既定は `false`（改名は明示 opt-in）。
 *   `true` のときのみ `title` を Plan に含め、Gateway が Issue タイトルを更新する。
 */
export interface PivotOptions {
  readonly renameTitle?: boolean;
}

/**
 * ProductGoal エンティティに対する全操作を定義するUseCaseインターフェース。
 *
 * 各メソッドはバリデーション後にPlan（実行計画）を返す。
 *
 * ## 識別子（identifier）の意味
 *
 * - `identifier.id` は GitHub node-id（グローバル識別子）、`identifier.code` はリポジトリ内識別子
 *   （Issue番号）を表す。
 * - 既存参照操作は `code`（Issue番号）で項目を特定する。Gateway層が `code` から node-id を
 *   内部解決して操作を行う。`id` を渡してもこの解決ステップは省かれず、
 *   パフォーマンスやAPI制限に問題が出るまで実装変更は行わない方針。
 */
export interface ProductGoalUseCase {
  set(identifier: ProductGoalIdentifier, statement: GoalStatement): Plan;
  pivot(
    identifier: ProductGoalIdentifier,
    statement: GoalStatement,
    reason: ChangeReason,
    nextVersion: number,
    options?: PivotOptions,
  ): Plan;
  /** dry-run 用: バージョンを確定せず（プレースホルダ）、非バージョンの入力検証のみ行って Plan を返す。 */
  previewPivot(
    identifier: ProductGoalIdentifier,
    statement: GoalStatement,
    reason: ChangeReason,
    options?: PivotOptions,
  ): Plan;
  find(identifier: ProductGoalIdentifier): Plan;
}

/**
 * pivot / previewPivot 共通の入力検証。バージョン以外の必須項目を検証する。
 * @param identifier - ProductGoal の識別子
 * @param statement - 新しいゴール記述
 * @param reason - 変更理由
 */
function assertPivotInputs(
  identifier: ProductGoalIdentifier,
  statement: GoalStatement,
  reason: ChangeReason,
): void {
  assertTitleNonEmpty(identifier.title, "ProductGoal title");
  assertStringNonEmpty(statement.description, "GoalStatement description");
  assertStringNonEmpty(reason.description, "ChangeReason description");
  assertIdDefined(identifier.id, "pivot a product goal");
}

/**
 * pivot の Plan を構築する。pivot（実値）と previewPivot（プレースホルダ）の単一の構築経路。
 * @param identifier - ProductGoal の識別子
 * @param statement - 新しいゴール記述
 * @param reason - 変更理由
 * @param version - 履歴行とVersionコメントに用いるバージョン表示値
 * @param renameTitle - update ステップへ title を含めるか（false のとき改名しない）
 * @returns pivot の Plan
 */
function buildGoalPivotPlan(
  identifier: ProductGoalIdentifier,
  statement: GoalStatement,
  reason: ChangeReason,
  version: VersionLabel,
  renameTitle: boolean,
): Plan {
  return {
    summary: `Pivot product goal: ${identifier.title.value}`,
    steps: [
      scopeStep(identifier),
      {
        entity: "ProductGoal",
        operation: "update",
        params: {
          itemId: identifier.code,
          ...(renameTitle ? { title: identifier.title.value } : {}),
          bodyAppend: formatGoalHistoryLine(version, reason.description),
        },
      },
      {
        entity: "ProductGoal",
        operation: "comment",
        params: {
          body: formatGoalComment(statement, version),
        },
      },
    ],
  };
}

export const productGoalUseCase: ProductGoalUseCase & {
  executePlan(
    plan: Plan,
  ): Promise<
    ExecutionResult & { getStep(entity: string, operation: string): StepResult | undefined }
  >;
} = {
  set(identifier, statement): Plan {
    assertTitleNonEmpty(identifier.title, "ProductGoal title");
    assertStringNonEmpty(statement.description, "GoalStatement description");
    return {
      summary: `Set product goal: ${identifier.title.value}`,
      steps: [
        scopeStep(identifier),
        {
          entity: "ProductGoal",
          operation: "create",
          params: {
            title: identifier.title.value,
            body: formatGoalBody(1, statement),
          },
        },
        {
          entity: "ProductGoal",
          operation: "comment",
          params: {
            body: formatGoalComment(statement, 1),
          },
        },
      ],
    };
  },

  pivot(identifier, statement, reason, nextVersion, options): Plan {
    assertPivotInputs(identifier, statement, reason);
    assertNextVersion(nextVersion, "ProductGoal nextVersion");
    return buildGoalPivotPlan(
      identifier,
      statement,
      reason,
      nextVersion,
      options?.renameTitle ?? false,
    );
  },

  previewPivot(identifier, statement, reason, options): Plan {
    assertPivotInputs(identifier, statement, reason);
    return buildGoalPivotPlan(
      identifier,
      statement,
      reason,
      NEXT_VERSION_PLACEHOLDER,
      options?.renameTitle ?? false,
    );
  },

  find(identifier): Plan {
    assertTitleNonEmpty(identifier.title, "ProductGoal title");
    assertReferenceDefined(identifier.id, identifier.code, "find a product goal");
    return {
      summary: `Find product goal: ${identifier.title.value}`,
      steps: [
        scopeStep(identifier),
        { entity: "ProductGoal", operation: "view", params: { itemId: identifier.code } },
      ],
    };
  },

  async executePlan(
    plan: Plan,
  ): Promise<
    ExecutionResult & { getStep(entity: string, operation: string): StepResult | undefined }
  > {
    if (!_gateway) {
      throw new Error("ProductGoalUseCase not initialized. Call initProductGoalUseCase first.");
    }
    return await _executePlan(plan, _gateway);
  },
};
