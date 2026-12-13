/**
 * 計画後effort（`planned`）の入力解決と再導出を担う純粋モジュール。
 *
 * CLI（`estimate_planned_effort.ts`）から利用される。副作用を持たず、`composition-root` を
 * import しないため、テストから直接 import できる。
 * 数量の定義の正は `.github/context/management.md` §4.2.1。
 * 記法・記入例の正は `.opencode/guides/effort-metrics-guide.md` §2〜§3。
 *
 * @example 内訳から再導出する
 * ```ts
 * resolvePlannedEffort({ effort: { initial: 2, resolved: 2, discovered: 1, dismissed: 1 } });
 * // => { planned: 2, breakdown: { ..., remaining: 0, planned: 2 } }
 * ```
 * @example 後方互換（`planned` を直接指定する）
 * ```ts
 * resolvePlannedEffort({ plannedEstimate: 3 });
 * // => { planned: 3, breakdown: null }
 * ```
 */

/** 意思決定の内訳（入力6のうち、計画後見積に必要な5数量）。 */
export interface EffortBreakdownInput {
  /** 計画前見積（WP選択時に凍結した値） */
  readonly initial: number;
  /** 計画対話でPOが決定した件数 */
  readonly resolved: number;
  /** PO起点の新規決定要求（省略時0） */
  readonly incurred?: number;
  /** AI起点で発見した未決事項（省略時0） */
  readonly discovered?: number;
  /** `initial` のうち決定不要と判明した件数（省略時0） */
  readonly dismissed?: number;
}

/** 計画後見積の入力源。内訳 `effort` か `plannedEstimate` のどちらか一方が必須。 */
export interface PlannedEffortSource {
  /** 後方互換: `planned` を直接指定する旧形式 */
  readonly plannedEstimate?: number;
  /** 推奨: 意思決定の内訳。`remaining` / `planned` は本モジュールが再導出する */
  readonly effort?: EffortBreakdownInput;
}

/** 再導出後の内訳（導出2を含む）。 */
export interface PlannedEffortBreakdown {
  /** 計画前見積 */
  readonly initial: number;
  /** 計画対話でPOが決定した件数 */
  readonly resolved: number;
  /** PO起点の新規決定要求 */
  readonly incurred: number;
  /** AI起点で発見した未決事項 */
  readonly discovered: number;
  /** `initial` のうち決定不要と判明した件数 */
  readonly dismissed: number;
  /** 計画承認時点の未決定件数 = initial − resolved + incurred + discovered − dismissed */
  readonly remaining: number;
  /** 計画後の総量見込み = resolved + remaining */
  readonly planned: number;
}

/** `resolvePlannedEffort` の戻り値。 */
export interface ResolvedPlannedEffort {
  /** ProjectV2 の `planned_estimate` に書き込む値 */
  readonly planned: number;
  /** 内訳。後方互換入力（`plannedEstimate` 単独）の場合は null */
  readonly breakdown: PlannedEffortBreakdown | null;
}

/**
 * `INVALID_INPUT` 接頭辞付きのエラーを生成する。
 *
 * @param message 接頭辞を除いたエラー内容
 * @returns `INVALID_INPUT: ` で始まる Error
 */
function invalidInput(message: string): Error {
  return new Error(`INVALID_INPUT: ${message}`);
}

/**
 * 0以上の整数かを判定する。
 *
 * @param v 判定対象の値
 * @returns 0以上の整数なら true
 */
function isNonNegativeInteger(v: unknown): v is number {
  return isNonNegativeNumber(v) && Number.isInteger(v);
}

/**
 * 0以上の有限数かを判定する（後方互換入力用。整数に限定しない）。
 *
 * @param v 判定対象の値
 * @returns 0以上の有限数なら true
 */
function isNonNegativeNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0;
}

/**
 * 計画後effortの入力から `planned` を解決する。
 *
 * - `effort` 指定時は内訳から `remaining` / `planned` を再導出する。
 * - `plannedEstimate` 指定時は後方互換としてその値をそのまま `planned` に採用する。
 * - 両方指定・両方未指定・不正値（負値、非整数、`NaN`/`Infinity`、`dismissed > initial`、
 *   `remaining < 0`、`effort` がオブジェクトでない）は `INVALID_INPUT` で失敗する
 *   （曖昧な優先順位を残さない）。
 *
 * @param source 内訳または後方互換の `planned` 値
 * @returns 書き込み対象の `planned` と内訳（後方互換時は null）
 * @throws {Error} 入力が不正な場合（メッセージは `INVALID_INPUT: ...`）
 */
export function resolvePlannedEffort(source: PlannedEffortSource): ResolvedPlannedEffort {
  const { effort, plannedEstimate } = source;

  if (effort !== undefined && plannedEstimate !== undefined) {
    throw invalidInput("effort and plannedEstimate must not be specified together");
  }
  if (effort === undefined && plannedEstimate === undefined) {
    throw invalidInput("either effort or plannedEstimate is required");
  }

  if (effort === undefined) {
    if (!isNonNegativeNumber(plannedEstimate)) {
      throw invalidInput(
        `plannedEstimate must be a non-negative number (received: ${String(plannedEstimate)})`,
      );
    }
    return { planned: plannedEstimate, breakdown: null };
  }

  if (effort === null || typeof effort !== "object") {
    throw invalidInput(`effort must be an object (received: ${String(effort)})`);
  }

  const { initial, resolved } = effort;
  const incurred = effort.incurred ?? 0;
  const discovered = effort.discovered ?? 0;
  const dismissed = effort.dismissed ?? 0;

  // 検証順は initial → resolved → incurred → discovered → dismissed（先に出るエラーを固定する）
  const numericFields: ReadonlyArray<readonly [string, number]> = [
    ["initial", initial],
    ["resolved", resolved],
    ["incurred", incurred],
    ["discovered", discovered],
    ["dismissed", dismissed],
  ];
  for (const [key, value] of numericFields) {
    if (!isNonNegativeInteger(value)) {
      throw invalidInput(`effort.${key} must be a non-negative integer (received: ${value})`);
    }
  }

  if (dismissed > initial) {
    throw invalidInput(
      `effort.dismissed must not exceed effort.initial (received: dismissed ${dismissed}, initial ${initial})`,
    );
  }

  const remaining = initial - resolved + incurred + discovered - dismissed;
  if (remaining < 0) {
    throw invalidInput(
      `remaining must be non-negative (initial ${initial} − resolved ${resolved} + incurred ${incurred} + discovered ${discovered} − dismissed ${dismissed} = ${remaining})`,
    );
  }

  const planned = resolved + remaining;
  return {
    planned,
    breakdown: { initial, resolved, incurred, discovered, dismissed, remaining, planned },
  };
}

/**
 * 内訳を1行サマリへ整形する（記法の正は `effort-metrics-guide` §3.1）。
 *
 * @param breakdown 再導出済みの内訳
 * @param wpCode WP の Issue 番号（任意。指定時は `WP #<code>:` を前置する）
 * @returns `WP #<code>: initial a − resolved b + ... = remaining f → planned g` 形式の1行サマリ
 */
export function formatPlannedEffortSummary(
  breakdown: PlannedEffortBreakdown,
  wpCode?: string,
): string {
  const prefix = wpCode ? `WP #${wpCode}: ` : "";
  return `${prefix}initial ${breakdown.initial} − resolved ${breakdown.resolved} + incurred ${breakdown.incurred} + discovered ${breakdown.discovered} − dismissed ${breakdown.dismissed} = remaining ${breakdown.remaining} → planned ${breakdown.planned}`;
}
