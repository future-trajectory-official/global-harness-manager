#!/usr/bin/env -S deno run -A
import "../../../../../core/composition-root.ts";
import { wpId } from "../../../../../core/domain/types.ts";
import type { EffortRecord } from "../../../../../core/domain/types.ts";
import { workPackageUseCase } from "../../../../../core/domain/workpackage-usecase.ts";
import { runCli } from "../../../../../core/shared/cli/runner.ts";
import { formatPlannedEffortSummary, resolvePlannedEffort } from "./planned-effort.ts";
import type { PlannedEffortSource } from "./planned-effort.ts";

/** CLI 入力。`identifier` はこのスクリプト固有の封筒で、純粋ロジックは `PlannedEffortSource` のみ扱う。 */
interface EstimatePlannedEffortInput extends PlannedEffortSource {
  identifier: { title: string; id: string; code?: string };
}

/**
 * 入力の識別子を検証する。内訳の検証は `resolvePlannedEffort` が担う。
 *
 * @param input CLI 入力
 * @throws {Error} `identifier` または `identifier.id` が未設定の場合
 */
function validateInput(input: EstimatePlannedEffortInput): void {
  if (!input.identifier) throw new Error("INVALID_INPUT: identifier is required");
  if (!input.identifier.id) throw new Error("INVALID_INPUT: identifier.id must not be empty");
}

if (import.meta.main) {
  runCli<EstimatePlannedEffortInput>({
    validate: validateInput,
    buildPlan(input) {
      const { planned } = resolvePlannedEffort(input);
      const effort: EffortRecord = { initialEstimate: 0, plannedEstimate: planned };
      const identifier = wpId(input.identifier.title, input.identifier.id, input.identifier.code);
      return workPackageUseCase.estimatePlannedEffort(identifier, effort);
    },
    describe(input) {
      const { breakdown, planned } = resolvePlannedEffort(input);
      if (breakdown === null) return { plannedEstimate: planned };
      return {
        breakdown,
        summary: formatPlannedEffortSummary(breakdown, input.identifier.code),
      };
    },
    executePlan(plan) {
      return workPackageUseCase.executePlan(plan);
    },
  });
}
