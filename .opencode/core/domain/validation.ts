/** タイトル（{ value: string }）が空でないことを検証する。 */
export function assertTitleNonEmpty(title: { value: string }, label: string): void {
  if (!title.value) {
    throw new Error(`INVALID_INPUT: ${label} must not be empty`);
  }
}

/** 文字列が空でないことを検証する。 */
export function assertStringNonEmpty(value: string, label: string): void {
  if (!value) {
    throw new Error(`INVALID_INPUT: ${label} must not be empty`);
  }
}

/** エンティティの id が undefined でないことを検証する。 */
export function assertIdDefined(id: string | undefined, label: string): void {
  if (id === undefined) {
    throw new Error(
      `INVALID_INPUT: Cannot ${label} that has not been created yet (id is undefined)`,
    );
  }
}

/**
 * エンティティの参照に必要な識別子（id または code）が定義されていることを検証する。
 * find 等の読取り操作は GitHub node-id（id）が無くても Issue 番号（code）だけで実行可能。
 */
export function assertReferenceDefined(
  id: string | undefined,
  code: string | undefined,
  label: string,
): void {
  if (id === undefined && code === undefined) {
    throw new Error(
      `INVALID_INPUT: Cannot ${label} without a reference (id or code is undefined)`,
    );
  }
}

/**
 * pivot の次バージョンが 2 以上の整数であることを検証する。
 * 初版が 1 のため、pivot で採番するバージョンは 2 以上でなければならない。
 * @param nextVersion - 検証対象の次バージョン
 * @param label - エラーメッセージ用の項目名
 */
export function assertNextVersion(nextVersion: number, label: string): void {
  if (!Number.isInteger(nextVersion) || nextVersion < 2) {
    throw new Error(`INVALID_INPUT: ${label} must be an integer greater than or equal to 2`);
  }
}

/**
 * effort集計値（EffortSummary）が全て 0以上の有限数であることを検証する。
 * 部分指定・空オブジェクトによる harness-effort-summary への空記録を防ぐ。
 */
export function assertEffortSummary(
  effort: { initialEstimate: number; plannedEstimate: number; actual: number },
  label: string,
): void {
  for (const [key, value] of Object.entries(effort)) {
    if (!Number.isFinite(value) || value < 0) {
      throw new Error(`INVALID_INPUT: ${label}.${key} must be a finite non-negative number`);
    }
  }
}

/**
 * スプリントメトリクス（SprintMetrics）の数値サマリとナラティブを検証する。
 * - summary の各スコア（1-5）と velocity が正の有限数であること
 * - 5指標それぞれのナラティブが空でないこと
 */
export function assertSprintMetrics(
  metrics: {
    summary: {
      goalAchievementScore: number;
      estimationAccuracyScore: number;
      qualityIntegrityScore: number;
      collaborationDisciplineScore: number;
      velocity: number;
    };
    goalAchievement: string;
    estimationAccuracy: string;
    qualityIntegrity: string;
    collaborationDiscipline: string;
    velocity: string;
  },
): void {
  const label = "SprintMetrics";
  for (const [key, value] of Object.entries(metrics.summary)) {
    if (!Number.isFinite(value) || value < 0) {
      throw new Error(
        `INVALID_INPUT: ${label}.summary.${key} must be a finite non-negative number`,
      );
    }
  }
  for (
    const [key, value] of Object.entries({
      goalAchievement: metrics.goalAchievement,
      estimationAccuracy: metrics.estimationAccuracy,
      qualityIntegrity: metrics.qualityIntegrity,
      collaborationDiscipline: metrics.collaborationDiscipline,
      velocity: metrics.velocity,
    })
  ) {
    if (!value || value.trim() === "") {
      throw new Error(`INVALID_INPUT: ${label}.${key} must not be empty`);
    }
  }
}
