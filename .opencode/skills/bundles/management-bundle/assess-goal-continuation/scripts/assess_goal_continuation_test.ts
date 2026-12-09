import { assert, assertEquals, assertStringIncludes, assertThrows } from "@std/assert";
import {
  formatGoalComment,
  productGoalUseCase,
} from "../../../../../core/domain/product-goal-usecase.ts";
import type {
  ChangeReason,
  GoalStatement,
  ProductGoalIdentifier,
} from "../../../../../core/domain/types.ts";
import {
  assertVersionIncreases,
  buildPivotPlan,
  buildPivotPreview,
  computeNextVersion,
  extractLastHistoryVersion,
  extractMaxVersion,
  NEXT_VERSION_PLACEHOLDER,
  readComments,
  resolveDisplayTitle,
  resolveNextVersion,
  validateInput,
} from "./assess_goal_continuation.ts";
function makeScope() {
  return { owner: "my-org", repository: "my-repo" };
}

function makeIdentifier(overrides?: Partial<ProductGoalIdentifier>): ProductGoalIdentifier {
  return {
    scope: makeScope(),
    title: { value: "Product Goal" },
    id: "pending",
    code: "42",
    describe: () => ({ summary: "describe", steps: [] }),
    ...overrides,
  };
}

/** 選択した dry-run 実行結果（終了コードと標準出力）。 */
interface DryRunResult {
  readonly code: number;
  readonly stdout: string;
}

/**
 * スクリプトを dry-run モードで子プロセス起動し、入力を JSON で渡す。
 * gh/git を呼ばないため通信なしで決定的に検証できる。
 * @param input - stdin に渡す入力オブジェクト
 * @returns 終了コードと標準出力
 */
async function runCliDryRun(input: unknown): Promise<DryRunResult> {
  const scriptUrl = new URL("./assess_goal_continuation.ts", import.meta.url);
  const command = new Deno.Command(Deno.execPath(), {
    args: ["run", "-A", scriptUrl.pathname, "--dry-run"],
    stdin: "piped",
    stdout: "piped",
    stderr: "piped",
  });
  const child = command.spawn();
  const writer = child.stdin.getWriter();
  await writer.write(new TextEncoder().encode(JSON.stringify(input)));
  await writer.close();
  const { code, stdout } = await child.output();
  return { code, stdout: new TextDecoder().decode(stdout) };
}

/**
 * dry-run 出力から pivot Plan の update ステップを取り出す。
 * @param stdout - dry-run の標準出力（JSON）
 * @returns update ステップ、存在しなければ undefined
 */
function findUpdateStep(stdout: string): { params: Record<string, unknown> } | undefined {
  const plan = JSON.parse(stdout) as {
    steps?: Array<{ operation?: string; params?: Record<string, unknown> }>;
  };
  return plan.steps?.find((step) => step.operation === "update") as
    | { params: Record<string, unknown> }
    | undefined;
}

Deno.test("assess-goal-continuation - 確認フェーズ: find が view Plan を生成する", () => {
  const identifier = makeIdentifier();
  const plan = productGoalUseCase.find(identifier);

  assertEquals(plan.summary, "Find product goal: Product Goal");
  assertEquals(plan.steps.length, 2);
  assertEquals(plan.steps[0].entity, "Scope");
  assertEquals(plan.steps[0].operation, "resolve");
  assertEquals(plan.steps[1].entity, "ProductGoal");
  assertEquals(plan.steps[1].operation, "view");
  assertEquals(plan.steps[1].params.itemId, "42");
});

/** AC3: dry-run の pivot プレビューが Domain の Plan を経由し、プレースホルダを表示することを確認する。 */
Deno.test("assess-goal-continuation - dry-run プレビューが previewPivot と同一構造でプレースホルダを持つ", () => {
  const preview = buildPivotPreview(makeScope(), "Product Goal", {
    description: "New goal",
    reason: "Direction changed",
    code: "42",
  });

  assertEquals(preview.nextVersion, NEXT_VERSION_PLACEHOLDER);
  assertEquals(preview.summary, "Pivot product goal: Product Goal");
  assertEquals(preview.steps.length, 3);
  assertEquals(preview.steps[0].entity, "Scope");
  assertEquals(preview.steps[1].operation, "update");
  assertEquals(preview.steps[2].operation, "comment");

  assertStringIncludes(
    preview.steps[1].params.bodyAppend as string,
    `| ${NEXT_VERSION_PLACEHOLDER} |`,
  );
  assertStringIncludes(
    preview.steps[2].params.body as string,
    `# Version: ${NEXT_VERSION_PLACEHOLDER}`,
  );

  // 本実行の Plan と step 形状（entity/operation）が一致すること（ドリフト防止）
  const actual = productGoalUseCase.pivot(
    makeIdentifier(),
    { description: "New goal" },
    { description: "Direction changed" },
    3,
  );
  assertEquals(
    preview.steps.map((s) => `${s.entity}:${s.operation}`),
    actual.steps.map((s) => `${s.entity}:${s.operation}`),
  );
});

/**
 * ユースケース: title を省略した pivot が Issue タイトルを改名しないこと
 * 検証意図: options 省略時（既定 renameTitle=false）の update ステップに title が含まれない
 */
Deno.test("assess-goal-continuation - title 省略時は pivot の update に title を含めない", () => {
  const identifier = makeIdentifier();
  const statement: GoalStatement = { description: "New goal" };
  const reason: ChangeReason = { description: "Direction changed" };
  const plan = productGoalUseCase.pivot(identifier, statement, reason, 2);

  assertEquals(plan.steps[1].operation, "update");
  assert(
    !Object.prototype.hasOwnProperty.call(plan.steps[1].params, "title"),
    "update params must not contain title when title is omitted",
  );
});

/**
 * ユースケース: 実実行経路が使う Plan 構築ヘルパーが改名意図を正しく反映すること
 * 検証意図: buildPivotPlan(renameTitle=false) は title を含めず、true のときのみ含める
 */
Deno.test("assess-goal-continuation - buildPivotPlan が renameTitle を配線する", () => {
  const pivot = { description: "New goal", reason: "Changed", code: "42" };

  const noRename = buildPivotPlan(makeScope(), "Product Goal", pivot, 2, false);
  assert(!Object.prototype.hasOwnProperty.call(noRename.steps[1].params, "title"));

  const rename = buildPivotPlan(makeScope(), "My Goal", pivot, 2, true);
  assertEquals(rename.steps[1].params.title, "My Goal");
});

/**
 * ユースケース: title 省略時の CLI dry-run が改名を予告しないこと
 * 検証意図: dry-run 出力を構造として解釈し、update ステップに title キーが無い
 */
Deno.test("assess-goal-continuation - title 省略の CLI dry-run は update に title を出さない", async () => {
  const { code, stdout } = await runCliDryRun({
    pivot: { description: "d", reason: "r", code: "42" },
  });

  assertEquals(code, 0);
  const update = findUpdateStep(stdout);
  assert(update, "update step must exist");
  assert(
    !Object.prototype.hasOwnProperty.call(update?.params ?? {}, "title"),
    `update params must not contain title: ${stdout}`,
  );
});

/**
 * ユースケース: title を明示した pivot は Issue タイトルを更新すること
 * 検証意図: renameTitle=true のとき update ステップに identifier.title が入る
 */
Deno.test("assess-goal-continuation - title 明示時は pivot の update に title を含める", () => {
  const identifier = makeIdentifier({ title: { value: "My Goal" } });
  const statement: GoalStatement = { description: "New goal" };
  const reason: ChangeReason = { description: "Direction changed" };
  const plan = productGoalUseCase.pivot(identifier, statement, reason, 2, { renameTitle: true });

  assertEquals(plan.steps[1].operation, "update");
  assertEquals(plan.steps[1].params.title, "My Goal");
});

/**
 * ユースケース: title 明示時の CLI dry-run が改名を予告すること
 * 検証意図: 入力 title が update ステップの title として出力される
 */
Deno.test("assess-goal-continuation - title 明示の CLI dry-run は update に title を出す", async () => {
  const { code, stdout } = await runCliDryRun({
    title: "My Goal",
    pivot: { description: "d", reason: "r", code: "42" },
  });

  assertEquals(code, 0);
  assertEquals(findUpdateStep(stdout)?.params.title, "My Goal");
});

/**
 * ユースケース: scope 未解決でもタイトル生成に既定値 unknown を使わないこと
 * 検証意図: 省略・空白・空文字の title は固定表示タイトルになり "unknown" を含まない
 */
Deno.test("assess-goal-continuation - resolveDisplayTitle: unknown を含むタイトルを生成しない", () => {
  assertEquals(resolveDisplayTitle(undefined), "Product Goal");
  assertEquals(resolveDisplayTitle(""), "Product Goal");
  assertEquals(resolveDisplayTitle("   "), "Product Goal");
  assert(!resolveDisplayTitle(undefined).includes("unknown"));
});

/**
 * ユースケース: scope・title 省略時の CLI dry-run が unknown を出力しないこと
 * 検証意図: 入力から scope を落としても "unknown" が表示に現れない
 */
Deno.test("assess-goal-continuation - scope/title 省略の CLI dry-run に unknown が現れない", async () => {
  const { code, stdout } = await runCliDryRun({
    pivot: { description: "d", reason: "r", code: "42" },
  });

  assertEquals(code, 0);
  const plan = JSON.parse(stdout) as { summary?: string };
  assert(
    !(plan.summary ?? "").includes("unknown"),
    `dry-run summary must not contain unknown: ${stdout}`,
  );
  const update = findUpdateStep(stdout);
  assert(update, "update step must exist");
  assert(
    !Object.prototype.hasOwnProperty.call(update?.params ?? {}, "title"),
    `update params must not contain title: ${stdout}`,
  );
});

/** AC3: dry-run プレビューも本実行と同じ入力検証を行うことを確認する。 */
Deno.test("assess-goal-continuation - dry-run プレビューが入力検証を迂回しない", () => {
  assertThrows(
    () => buildPivotPreview(makeScope(), "", { description: "d", reason: "r", code: "42" }),
    Error,
    "INVALID_INPUT",
  );
});

Deno.test("assess-goal-continuation - 更新フェーズ: pivot が update+comment の2 Step を持つ Plan を返す", () => {
  const identifier = makeIdentifier();
  const statement: GoalStatement = { description: "New goal" };
  const reason: ChangeReason = { description: "Direction changed" };
  const plan = productGoalUseCase.pivot(identifier, statement, reason, 2);

  assertEquals(plan.summary, "Pivot product goal: Product Goal");
  assertEquals(plan.steps.length, 3);
  assertEquals(plan.steps[0].entity, "Scope");
  assertEquals(plan.steps[0].operation, "resolve");
  assertEquals(plan.steps[1].entity, "ProductGoal");
  assertEquals(plan.steps[1].operation, "update");
  assertEquals(plan.steps[2].entity, "ProductGoal");
  assertEquals(plan.steps[2].operation, "comment");
});

Deno.test("assess-goal-continuation - 更新フェーズ: pivot の itemId に code が設定される", () => {
  const identifier = makeIdentifier({ code: "99" });
  const statement: GoalStatement = { description: "New goal" };
  const reason: ChangeReason = { description: "Reason" };
  const plan = productGoalUseCase.pivot(identifier, statement, reason, 2);

  assertEquals(plan.steps[1].params.itemId, "99");
});

Deno.test("assess-goal-continuation - pivot.description 欠落でエラー", () => {
  assertThrows(
    () => validateInput({ pivot: { description: "", reason: "r", code: "1" } }),
    Error,
    "INVALID_INPUT: pivot.description is required",
  );
});

Deno.test("assess-goal-continuation - pivot.reason 欠落でエラー", () => {
  assertThrows(
    () => validateInput({ pivot: { description: "d", reason: "", code: "1" } }),
    Error,
    "INVALID_INPUT: pivot.reason is required",
  );
});

Deno.test("assess-goal-continuation - pivot.code 欠落でエラー", () => {
  assertThrows(
    () => validateInput({ pivot: { description: "d", reason: "r", code: "" } }),
    Error,
    "INVALID_INPUT: pivot.code is required",
  );
});

Deno.test("assess-goal-continuation - title 省略時は妥当", () => {
  validateInput({});
});

Deno.test("assess-goal-continuation - title が文字列以外ならエラー", () => {
  assertThrows(
    () => validateInput({ title: 123 as unknown as string }),
    Error,
    "INVALID_INPUT: title must be a string",
  );
});

Deno.test("assess-goal-continuation - pivot全項目ありは妥当", () => {
  validateInput({ pivot: { description: "d", reason: "r", code: "1" } });
});

// ======== AC3 / AC4: 次バージョンの算出 ========

/** AC3: Versionコメントから最大バージョンを抽出することを確認する。 */
Deno.test("assess-goal-continuation - extractMaxVersion: コメントから最大バージョンを抽出する", () => {
  const comments = [
    { body: "# Version: 1\n\n## Goal\n\nfirst" },
    { body: "# Version: 2\n\n## Goal\n\nsecond" },
  ];
  assertEquals(extractMaxVersion(comments), 2);
});

/** AC3: コメントが無い場合に 0 を返すことを確認する。 */
Deno.test("assess-goal-continuation - extractMaxVersion: コメント無しは 0", () => {
  assertEquals(extractMaxVersion([]), 0);
});

/** AC3: Version表記の無いコメントを無視することを確認する。 */
Deno.test("assess-goal-continuation - extractMaxVersion: Version表記の無いコメントは無視する", () => {
  const comments = [{ body: "ただのコメント" }, { body: "# Version: 3" }];
  assertEquals(extractMaxVersion(comments), 3);
});

/** AC3: 次バージョンが最大値+1 になることを確認する。 */
Deno.test("assess-goal-continuation - resolveNextVersion: 最大値+1 を返す", () => {
  assertEquals(resolveNextVersion(0), 2);
  assertEquals(resolveNextVersion(1), 2);
  assertEquals(resolveNextVersion(2), 3);
  assertEquals(resolveNextVersion(12), 13);
});

/** AC4: 次バージョンが常に既存最大値より大きいことを確認する。 */
Deno.test("assess-goal-continuation - resolveNextVersion: 常に既存最大値より大きい（戻り・スキップなし）", () => {
  for (let maxExisting = 0; maxExisting <= 20; maxExisting++) {
    const next = resolveNextVersion(maxExisting);
    const expected = maxExisting === 0 ? 2 : maxExisting + 1;
    assertEquals(next, expected);
    assert(next > maxExisting, `next (${next}) must be greater than max (${maxExisting})`);
  }
});

/** AC4: 異常な既存最大値がエラーになることを確認する。 */
Deno.test("assess-goal-continuation - resolveNextVersion: 負数・非整数はエラー", () => {
  for (const invalid of [-1, 1.5, NaN]) {
    assertThrows(
      () => resolveNextVersion(invalid),
      Error,
      "INVALID_INPUT: maxExisting must be a non-negative integer",
    );
  }
});

/** AC4: 最大値以下の次バージョンを防御的に拒否することを確認する。 */
Deno.test("assess-goal-continuation - assertVersionIncreases: 最大値以下の次バージョンはエラー", () => {
  assertVersionIncreases(3, 2);
  assertThrows(
    () => assertVersionIncreases(2, 2),
    Error,
    "INVALID_INPUT: next version (2) must be greater than existing max (2)",
  );
  assertThrows(
    () => assertVersionIncreases(1, 2),
    Error,
    "INVALID_INPUT: next version (1) must be greater than existing max (2)",
  );
});

/** AC3: Versionコメントは先頭行の完全一致のみを版として扱うことを確認する（引用・見出し・コードフェンスの誤検出防止）。 */
Deno.test("assess-goal-continuation - extractMaxVersion: 先頭行以外の Version 表記を無視する", () => {
  const comments = [
    { body: "# Version: 2\n\n## Goal\n\nbody" },
    { body: "## Version: 9" },
    { body: "以前は # Version: 7 だった" },
    { body: "```\n# Version: 42\n```" },
  ];
  assertEquals(extractMaxVersion(comments), 2);
});

/** AC3: 実フォーマッタ出力との round-trip を確認する（書式変更の検知）。 */
Deno.test("assess-goal-continuation - extractMaxVersion: 実フォーマッタ出力から抽出できる", () => {
  const body = formatGoalComment({ description: "goal" }, 5);
  assertEquals(extractMaxVersion([{ body }]), 5);
});

/** C-1: view 出力が欠落/不正な場合は無言で0件にせずエラーにすることを確認する。 */
Deno.test("assess-goal-continuation - readComments: view 出力欠落はエラー", () => {
  assertThrows(
    () => readComments(undefined),
    Error,
    "INVALID_INPUT: cannot determine next version",
  );
  assertThrows(() => readComments(null), Error, "INVALID_INPUT: cannot determine next version");
});

/** C-1: comments が配列でない場合もエラーにすることを確認する。 */
Deno.test("assess-goal-continuation - readComments: comments が配列でない場合はエラー", () => {
  assertThrows(() => readComments({}), Error, "INVALID_INPUT: cannot determine next version");
  assertThrows(
    () => readComments({ comments: "x" }),
    Error,
    "INVALID_INPUT: cannot determine next version",
  );
  assertEquals(readComments({ comments: [] }), []);
});

/** AC3: CLI の --dry-run が gh を呼ばずにプレースホルダを出力することを確認する（dry-run 不変条件）。 */
Deno.test("assess-goal-continuation - CLI --dry-run は API を呼ばずプレースホルダを出力する", async () => {
  const scriptUrl = new URL("./assess_goal_continuation.ts", import.meta.url);
  const command = new Deno.Command(Deno.execPath(), {
    args: ["run", "-A", scriptUrl.pathname, "--dry-run"],
    stdin: "piped",
    stdout: "piped",
    stderr: "piped",
  });
  const child = command.spawn();
  const writer = child.stdin.getWriter();
  await writer.write(
    new TextEncoder().encode(
      JSON.stringify({ pivot: { description: "d", reason: "r", code: "42" } }),
    ),
  );
  await writer.close();
  const { code, stdout } = await child.output();
  const out = new TextDecoder().decode(stdout);

  assertEquals(code, 0);
  assertStringIncludes(out, `"nextVersion": "${NEXT_VERSION_PLACEHOLDER}"`);
  assertStringIncludes(out, `# Version: ${NEXT_VERSION_PLACEHOLDER}`);
});

/** Arch M-4: 履歴表（本文）から最大バージョンを抽出できることを確認する。 */
Deno.test("assess-goal-continuation - extractLastHistoryVersion: 履歴表の最大バージョンを抽出する", () => {
  const body =
    "## History\n\n| 日付 | バージョン | 概要 |\n| ---- | ---------- | ---- |\n| 2026-07-03 | 1 | 開始 |\n| 2026-07-03 | 2 | 変更 |\n";
  assertEquals(extractLastHistoryVersion(body), 2);
});

/** Arch M-4: 履歴表が無い/壊れている場合は 0 を返すことを確認する。 */
Deno.test("assess-goal-continuation - extractLastHistoryVersion: 履歴行が無ければ 0", () => {
  assertEquals(extractLastHistoryVersion(undefined), 0);
  assertEquals(extractLastHistoryVersion(""), 0);
  assertEquals(extractLastHistoryVersion("ただの本文\n| 日付 | バージョン |"), 0);
});

/** Arch M-4: update成功/comment失敗（履歴表のみ先行）でも重複しないことを確認する。 */
Deno.test("assess-goal-continuation - computeNextVersion: 履歴表がコメントより先行していても重複しない", () => {
  const viewOutput = {
    body:
      "| 日付 | バージョン | 概要 |\n| ---- | ---- | ---- |\n| 1 | 1 | 開始 |\n| 2 | 2 | 変更 |\n| 3 | 3 | 追記済み |",
    comments: [{ body: "# Version: 1" }, { body: "# Version: 2" }],
  };
  assertEquals(computeNextVersion(viewOutput), 4);
});

/** Arch M-4: comment成功/update失敗（コメントのみ先行）でも欠番にならないことを確認する。 */
Deno.test("assess-goal-continuation - computeNextVersion: コメントが履歴表より先行していても欠番にならない", () => {
  const viewOutput = {
    body:
      "| 日付 | バージョン | 概要 |\n| ---- | ---- | ---- |\n| 1 | 1 | 開始 |\n| 2 | 2 | 変更 |",
    comments: [
      { body: "# Version: 1" },
      { body: "# Version: 2" },
      { body: "# Version: 3" },
    ],
  };
  assertEquals(computeNextVersion(viewOutput), 4);
});

/** Arch M-4: 両方が揃っている通常ケースで最大値+1 になることを確認する。 */
Deno.test("assess-goal-continuation - computeNextVersion: 両情報源の最大値+1 を返す", () => {
  const viewOutput = {
    body:
      "| 日付 | バージョン | 概要 |\n| ---- | ---- | ---- |\n| 1 | 1 | 開始 |\n| 2 | 2 | 変更 |",
    comments: [{ body: "# Version: 1" }, { body: "# Version: 2" }],
  };
  assertEquals(computeNextVersion(viewOutput), 3);
});
