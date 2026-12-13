import { assertEquals, assertThrows } from "@std/assert";
import { formatPlannedEffortSummary, resolvePlannedEffort } from "./planned-effort.ts";

/**
 * ユースケース: 内訳を渡すと remaining / planned が再導出されること
 * 検証意図: initial 2 − resolved 2 + incurred 0 + discovered 1 − dismissed 1 = remaining 0、planned 2 になる
 */
Deno.test("resolvePlannedEffort - derives planned from breakdown", () => {
  const result = resolvePlannedEffort({
    effort: { initial: 2, resolved: 2, discovered: 1, dismissed: 1 },
  });
  assertEquals(result.planned, 2);
  assertEquals(result.breakdown, {
    initial: 2,
    resolved: 2,
    incurred: 0,
    discovered: 1,
    dismissed: 1,
    remaining: 0,
    planned: 2,
  });
});

/**
 * ユースケース: incurred の正値が加算されること
 * 検証意図: initial 2 − resolved 1 + incurred 2 = remaining 3、planned 4 になる
 */
Deno.test("resolvePlannedEffort - adds incurred", () => {
  const result = resolvePlannedEffort({
    effort: { initial: 2, resolved: 1, incurred: 2 },
  });
  assertEquals(result.breakdown?.remaining, 3);
  assertEquals(result.planned, 4);
});

/**
 * ユースケース: incurred / discovered / dismissed の同時指定が式どおりに合算されること
 * 検証意図: 3 − 2 + 2 + 1 − 3 = remaining 1、planned 3 になる
 */
Deno.test("resolvePlannedEffort - combines all breakdown terms", () => {
  const result = resolvePlannedEffort({
    effort: { initial: 3, resolved: 2, incurred: 2, discovered: 1, dismissed: 3 },
  });
  assertEquals(result.breakdown?.remaining, 1);
  assertEquals(result.planned, 3);
});

/**
 * ユースケース: 上方修正（discovered あり）で planned が initial を上回ること
 * 検証意図: remaining = 3 − 2 + 0 + 1 − 0 = 2、planned = 2 + 2 = 4 になる
 */
Deno.test("resolvePlannedEffort - allows planned greater than initial", () => {
  const result = resolvePlannedEffort({ effort: { initial: 3, resolved: 2, discovered: 1 } });
  assertEquals(result.breakdown?.remaining, 2);
  assertEquals(result.planned, 4);
});

/**
 * ユースケース: 下方修正（dismissed あり）を許容すること
 * 検証意図: planned < initial でもエラーにならず planned = 1 になる
 */
Deno.test("resolvePlannedEffort - allows planned less than initial", () => {
  const result = resolvePlannedEffort({ effort: { initial: 3, resolved: 1, dismissed: 2 } });
  assertEquals(result.planned, 1);
});

/**
 * ユースケース: effort 内訳経路で resolved を増減しても planned が変わらないこと
 * 検証意図: management.md §4.2.1 の `planned = resolved + remaining` に
 * `remaining = initial − resolved + incurred + discovered − dismissed` を代入すると resolved が相殺され、
 * `planned = initial + incurred + discovered − dismissed` になる。resolved 0/2/3/5 で planned は常に 5、
 * remaining は 5/3/2/0 になる。`plannedEstimate` 単独の旧経路は breakdown が null のため対象外。
 */
Deno.test("resolvePlannedEffort - keeps planned invariant when resolved changes (breakdown input)", () => {
  const fixedTerms = { initial: 3, incurred: 1, discovered: 1, dismissed: 0 };
  const cases = [
    [0, 5],
    [2, 3],
    [3, 2],
    [5, 0],
  ] as const;
  for (const [resolved, remaining] of cases) {
    const result = resolvePlannedEffort({ effort: { ...fixedTerms, resolved } });
    assertEquals(result.planned, 5, `resolved=${resolved} のとき planned は 5`);
    assertEquals(
      result.breakdown!.remaining,
      remaining,
      `resolved=${resolved} のとき remaining=${remaining}`,
    );
  }
});

/**
 * ユースケース: 後方互換入力（plannedEstimate 単独）が従来どおり通ること
 * 検証意図: planned が入力値と一致し、内訳は null になる
 */
Deno.test("resolvePlannedEffort - keeps backward compatibility with plannedEstimate", () => {
  const result = resolvePlannedEffort({ plannedEstimate: 3 });
  assertEquals(result.planned, 3);
  assertEquals(result.breakdown, null);
});

/**
 * ユースケース: 後方互換入力の境界値（0）が通ること
 * 検証意図: plannedEstimate 0 で planned 0 になる
 */
Deno.test("resolvePlannedEffort - accepts zero plannedEstimate", () => {
  assertEquals(resolvePlannedEffort({ plannedEstimate: 0 }).planned, 0);
});

/**
 * ユースケース: 入力種別が曖昧な場合に拒否すること
 * 検証意図: effort と plannedEstimate の同時指定が INVALID_INPUT で失敗する
 */
Deno.test("resolvePlannedEffort - rejects both effort and plannedEstimate", () => {
  assertThrows(
    () => resolvePlannedEffort({ effort: { initial: 1, resolved: 1 }, plannedEstimate: 1 }),
    Error,
    "INVALID_INPUT",
  );
});

/**
 * ユースケース: 入力が欠落している場合に拒否すること
 * 検証意図: effort も plannedEstimate も無い入力が INVALID_INPUT で失敗する
 */
Deno.test("resolvePlannedEffort - rejects missing input", () => {
  assertThrows(() => resolvePlannedEffort({}), Error, "INVALID_INPUT");
});

/**
 * ユースケース: effort が null の場合に INVALID_INPUT で拒否すること
 * 検証意図: TypeError ではなく契約どおりのエラーコードで失敗する
 */
Deno.test("resolvePlannedEffort - rejects null effort", () => {
  assertThrows(
    // deno-lint-ignore no-explicit-any
    () => resolvePlannedEffort({ effort: null } as any),
    Error,
    "INVALID_INPUT",
  );
});

/**
 * ユースケース: effort がオブジェクトでない場合に拒否すること
 * 検証意図: 文字列の effort が INVALID_INPUT で失敗する
 */
Deno.test("resolvePlannedEffort - rejects non-object effort", () => {
  assertThrows(
    // deno-lint-ignore no-explicit-any
    () => resolvePlannedEffort({ effort: "2" } as any),
    Error,
    "INVALID_INPUT",
  );
});

/**
 * ユースケース: 負値の内訳を拒否すること
 * 検証意図: resolved / dismissed が負値のとき INVALID_INPUT で失敗する
 */
Deno.test("resolvePlannedEffort - rejects negative values", () => {
  assertThrows(
    () => resolvePlannedEffort({ effort: { initial: 2, resolved: -1 } }),
    Error,
    "INVALID_INPUT",
  );
  assertThrows(
    () => resolvePlannedEffort({ effort: { initial: 2, resolved: 1, dismissed: -1 } }),
    Error,
    "INVALID_INPUT",
  );
});

/**
 * ユースケース: 非整数の内訳を拒否すること
 * 検証意図: 0.5 のような小数は 1論点=1決定の単位に反するため INVALID_INPUT で失敗する
 */
Deno.test("resolvePlannedEffort - rejects non-integer values", () => {
  assertThrows(
    () => resolvePlannedEffort({ effort: { initial: 2, resolved: 0.5 } }),
    Error,
    "INVALID_INPUT",
  );
});

/**
 * ユースケース: NaN / Infinity の内訳を拒否すること
 * 検証意図: 有限の整数のみ受理する（NaN・Infinity は INVALID_INPUT）
 */
Deno.test("resolvePlannedEffort - rejects NaN and Infinity in breakdown", () => {
  assertThrows(
    () => resolvePlannedEffort({ effort: { initial: Number.NaN, resolved: 0 } }),
    Error,
    "INVALID_INPUT",
  );
  assertThrows(
    () => resolvePlannedEffort({ effort: { initial: Number.POSITIVE_INFINITY, resolved: 0 } }),
    Error,
    "INVALID_INPUT",
  );
});

/**
 * ユースケース: 後方互換入力の不正値を拒否すること
 * 検証意図: 負値・文字列・NaN・Infinity が INVALID_INPUT で失敗する
 */
Deno.test("resolvePlannedEffort - rejects invalid plannedEstimate", () => {
  assertThrows(() => resolvePlannedEffort({ plannedEstimate: -1 }), Error, "INVALID_INPUT");
  assertThrows(
    // deno-lint-ignore no-explicit-any
    () => resolvePlannedEffort({ plannedEstimate: "3" } as any),
    Error,
    "INVALID_INPUT",
  );
  assertThrows(
    () => resolvePlannedEffort({ plannedEstimate: Number.NaN }),
    Error,
    "INVALID_INPUT",
  );
  assertThrows(
    () => resolvePlannedEffort({ plannedEstimate: Number.POSITIVE_INFINITY }),
    Error,
    "INVALID_INPUT",
  );
});

/**
 * ユースケース: dismissed が initial を超える場合を拒否すること
 * 検証意図: dismissed は initial の部分集合であるため INVALID_INPUT で失敗する
 */
Deno.test("resolvePlannedEffort - rejects dismissed greater than initial", () => {
  assertThrows(
    () => resolvePlannedEffort({ effort: { initial: 2, resolved: 0, dismissed: 3 } }),
    Error,
    "INVALID_INPUT",
  );
});

/**
 * ユースケース: remaining が負になる入力を拒否すること
 * 検証意図: initial 1 / resolved 2 のとき remaining = -1 となり INVALID_INPUT で失敗する
 */
Deno.test("resolvePlannedEffort - rejects negative remaining", () => {
  assertThrows(
    () => resolvePlannedEffort({ effort: { initial: 1, resolved: 2 } }),
    Error,
    "INVALID_INPUT",
  );
});

/**
 * ユースケース: initial 0 / resolved 0 の境界値が通ること
 * 検証意図: remaining 0 / planned 0 になる
 */
Deno.test("resolvePlannedEffort - handles zero breakdown", () => {
  const result = resolvePlannedEffort({ effort: { initial: 0, resolved: 0 } });
  assertEquals(result.planned, 0);
  assertEquals(result.breakdown?.remaining, 0);
});

/**
 * ユースケース: 1行サマリが effort-metrics-guide §3.1 の記法で生成されること
 * 検証意図: WP番号の有無で前置が変わり、式の各項が breakdown と一致する
 */
Deno.test("formatPlannedEffortSummary - formats one-line summary", () => {
  const result = resolvePlannedEffort({
    effort: { initial: 2, resolved: 2, discovered: 1, dismissed: 1 },
  });
  assertEquals(
    formatPlannedEffortSummary(result.breakdown!, "942"),
    "WP #942: initial 2 − resolved 2 + incurred 0 + discovered 1 − dismissed 1 = remaining 0 → planned 2",
  );
  assertEquals(
    formatPlannedEffortSummary(result.breakdown!),
    "initial 2 − resolved 2 + incurred 0 + discovered 1 − dismissed 1 = remaining 0 → planned 2",
  );
});
