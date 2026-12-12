/**
 * セッション計画テンプレート群の構造（論点節・決定一覧・`D-n` 採番・GUARD 契約）を検証するテスト。
 *
 * 目的:
 * - 「節が存在する」だけで中身が空でも通る検証を避ける（語彙・表構造・順序・件数を確認する）。
 * - `validate-task.ts` の `getPhaseSection` が該当 H3 不在時に無音パスする挙動に対し、
 *   GUARD の宣言内容と本文の実在を**ゴールデン期待値**で固定する（GUARD 側の改変も検知する）。
 * - GUARD の解釈は本番実装 `parseGuardBlock` を再利用し、パーサの二重実装による乖離を避ける。
 */

import { assert, assertEquals } from "@std/assert";
import { type GuardRules, parseGuardBlock } from "./validate-task.ts";

/** 論点節を持つ実装計画テンプレート（`import.meta.url` 基準で CWD 非依存に解決する） */
const PLAN_TEMPLATE_URL = new URL("../assets/implementation_plan_template.md", import.meta.url);

/** GUARD ブロックを持つタスクテンプレート */
const TASK_TEMPLATE_URL = new URL("../references/task-template.md", import.meta.url);

/** 論点節の見出し（完全一致を要求する） */
const DISCUSSION_HEADING = "## 論点（未確定の設計判断）";
const AC_HEADING = "## 受入基準 (AC)";
const STEPS_HEADING = "## 具体的な作業ステップ";
const DECISIONS_HEADING = "### 決定一覧";
const PLANNED_EFFORT_HEADING = "## 計画後見積（再導出）";

/** 計画後見積節に必須の語彙（空節・語彙欠落を検知する） */
const PLANNED_EFFORT_VOCABULARY = ["remaining", "planned < initial", "凍結"] as const;

/** 論点節に必須の語彙（見出し行を除いた本文で確認する） */
const DISCUSSION_VOCABULARY = ["論点", "選択肢", "推奨", "決定"] as const;

/** 論点一覧の「状態」に許容する語彙 */
const DISCUSSION_STATES = ["未確定", "PO委任", "見送り"] as const;

/** Phase 3 が決定単位で提示されるために本文へ必要な語彙 */
const PHASE3_VOCABULARY = ["決定単位", "severity", "D-n", "1応答"] as const;

/** GUARD が宣言すべき H3（ゴールデン期待値） */
const EXPECTED_H3 = ["Phase 1", "Phase 2", "Phase 3", "Phase 4"] as const;

/** Phase 3 に必須のキーワード（ゴールデン期待値。GUARD 側・本文側の双方に必要） */
const EXPECTED_PHASE3_KEYWORDS = [
  "sub-agent:cross-role-review",
  "レビュー指摘対応",
  "refactoring-loop",
  "quality-verification",
  "hybrid-triage-commit",
] as const;

/**
 * 指定した H2 見出し行から次の H2 見出し直前までを切り出す（配下の H3 を含める）。
 * @param content テンプレート全文
 * @param headerLine H2 見出し行
 * @returns 該当節の本文。見出しが無い場合は空文字
 */
function extractH2Section(content: string, headerLine: string): string {
  const start = content.indexOf(headerLine);
  if (start === -1) return "";
  const after = content.slice(start);
  const next = after.search(/\n## (?!#)/);
  return next === -1 ? after : after.slice(0, next);
}

/**
 * 指定した H3 見出し行から次の H2/H3 見出し直前までを切り出す。
 * `validate-task.ts` の `getPhaseSection` と同一の境界規則（鏡像）である。
 * @param content テンプレート全文
 * @param headerLine H3 見出し行（例: `### Phase 3`）
 * @returns 該当節の本文。見出しが無い場合は空文字
 */
function extractSection(content: string, headerLine: string): string {
  const start = content.indexOf(headerLine);
  if (start === -1) return "";
  const after = content.slice(start);
  const next = after.search(/\n#{2,3} (?!#)/);
  return next === -1 ? after : after.slice(0, next);
}

/**
 * 指定レベルの見出しが行頭に存在するか判定する。
 * @param content テンプレート全文
 * @param level 見出しレベル（2 または 3）
 * @param text 見出しテキスト
 * @returns 行頭一致で存在する場合 true
 */
function hasHeading(content: string, level: number, text: string): boolean {
  const prefix = `${"#".repeat(level)} ${text}`;
  return content.split("\n").some((line) => line.trimStart().startsWith(prefix));
}

/**
 * 本文の行頭が指定プレフィックスで始まる行が存在するか判定する。
 * @param content 検証対象
 * @param prefix 行頭プレフィックス
 * @returns 存在する場合 true
 */
function hasLineStartingWith(content: string, prefix: string): boolean {
  return content.split("\n").some((line) => line.trimStart().startsWith(prefix));
}

/**
 * 節の本文（見出し行を除いた2行目以降）を取り出す。
 * @param section 見出しを含む節の本文
 * @returns 見出し行を除いた本文
 */
function extractBody(section: string): string {
  return section.split("\n").slice(1).join("\n");
}

/**
 * 計画後見積（再導出）節の存在・語彙・配置を検証する。
 * @param content 実装計画テンプレート全文
 * @returns 不備メッセージの一覧
 */
function checkPlannedEffortSection(content: string): string[] {
  const errors: string[] = [];
  const headingText = PLANNED_EFFORT_HEADING.replace(/^## /, "");
  if (!hasHeading(content, 2, headingText)) {
    return [`計画後見積節が見つかりません（H2見出し）: ${PLANNED_EFFORT_HEADING}`];
  }
  const headingCount = content.split(PLANNED_EFFORT_HEADING).length - 1;
  if (headingCount !== 1) {
    errors.push(`計画後見積節が ${headingCount} 個あります（1個であること）`);
  }
  const section = extractH2Section(content, PLANNED_EFFORT_HEADING);
  const body = extractBody(section);
  if (body.trim() === "") {
    errors.push("計画後見積節の本文が空です");
  }
  // 見出し行を除いた本文で語彙を確認する（見出しの語で空振りしないようにする）
  for (const word of PLANNED_EFFORT_VOCABULARY) {
    if (!body.includes(word)) errors.push(`計画後見積節に語彙「${word}」がありません`);
  }

  const ordered = [DISCUSSION_HEADING, PLANNED_EFFORT_HEADING, STEPS_HEADING];
  const missing = ordered.filter((heading) => content.indexOf(heading) === -1);
  if (missing.length > 0) {
    errors.push(`計画後見積節の配置判定に必要な見出しがありません: ${missing.join(" / ")}`);
  } else {
    const indexes = ordered.map((heading) => content.indexOf(heading));
    const sorted = indexes.every((value, i) => i === 0 || indexes[i - 1] < value);
    if (!sorted) {
      errors.push("計画後見積節の配置が 論点 → 計画後見積 → 作業ステップ の順になっていません");
    }
  }
  return errors;
}

/**
 * 実装計画テンプレートの構造不備を列挙する（空配列なら構造は健全）。
 * @param content 実装計画テンプレート全文
 * @returns 不備メッセージの一覧
 */
function checkPlanTemplate(content: string): string[] {
  const errors: string[] = [];

  if (content.trim() === "") {
    return ["テンプレートが空です"];
  }

  const discussion = extractH2Section(content, DISCUSSION_HEADING);
  if (discussion === "") {
    return [`論点節が見つかりません: ${DISCUSSION_HEADING}`];
  }

  // 見出し自身に「論点」が含まれるため、本文（2行目以降）で語彙を確認する
  const body = extractBody(discussion);
  for (const word of DISCUSSION_VOCABULARY) {
    if (!body.includes(word)) errors.push(`論点節に語彙「${word}」がありません`);
  }
  for (const state of DISCUSSION_STATES) {
    if (!discussion.includes(state)) errors.push(`論点節の状態語彙「${state}」がありません`);
  }
  if (!discussion.includes("D-n")) errors.push("論点節に D-n 採番規則がありません");
  if (!discussion.includes("D-1")) errors.push("論点節に採番例（D-1）がありません");

  if (!discussion.includes(DECISIONS_HEADING)) {
    errors.push(`論点節に「${DECISIONS_HEADING}」がありません`);
  } else {
    const decisions = extractSection(discussion, DECISIONS_HEADING);
    const headerRow = decisions.split("\n").find((line) => line.trimStart().startsWith("| 採番"));
    if (!headerRow) {
      errors.push("決定一覧のヘッダ行がありません");
    } else {
      for (const column of ["採番", "決定", "論点", "severity", "備考"]) {
        if (!headerRow.includes(column)) errors.push(`決定一覧に「${column}」列がありません`);
      }
    }
    if (!hasLineStartingWith(decisions, "| D-1")) {
      errors.push("決定一覧に D-1 の例示行がありません");
    }
  }

  const acIndex = content.indexOf(AC_HEADING);
  const discussionIndex = content.indexOf(DISCUSSION_HEADING);
  const stepsIndex = content.indexOf(STEPS_HEADING);
  if (!(acIndex < discussionIndex && discussionIndex < stepsIndex)) {
    errors.push("論点節の配置が AC → 論点 → 作業ステップ の順になっていません");
  }

  const headingCount = content.split(DISCUSSION_HEADING).length - 1;
  if (headingCount !== 1) {
    errors.push(`論点節が ${headingCount} 個あります（1個であること）`);
  }

  errors.push(...checkPlannedEffortSection(content));

  return errors;
}

/**
 * タスクテンプレートの見出し・メトリクスが GUARD 契約と一致するか検証する。
 * @param content タスクテンプレート全文
 * @param rules 解釈済みの GUARD ルール
 * @returns 不備メッセージの一覧
 */
function checkGuardContract(content: string, rules: GuardRules): string[] {
  const errors: string[] = [];

  for (const phase of EXPECTED_H3) {
    if (!rules.requiredH3s.includes(phase)) {
      errors.push(`GUARD:REQUIRED_H3 に ${phase} がありません`);
    }
    if (!hasHeading(content, 3, phase)) {
      errors.push(`本文に行頭一致の ### ${phase} がありません`);
    }
  }

  for (const h2 of rules.requiredH2s) {
    if (!hasHeading(content, 2, h2)) {
      errors.push(`本文に行頭一致の ## ${h2} がありません`);
    }
  }
  for (const metric of rules.requiredMetrics) {
    if (!content.includes(metric)) errors.push(`メトリクス「${metric}」がありません`);
  }

  return errors;
}

/**
 * Phase 3 が決定単位で提示されるための語彙・キーワードを検証する。
 * @param content タスクテンプレート全文
 * @param rules 解釈済みの GUARD ルール
 * @returns 不備メッセージの一覧
 */
function checkPhase3DecisionUnit(content: string, rules: GuardRules): string[] {
  const errors: string[] = [];

  const declaredKeywords = rules.requiredTasks
    .filter((task) => task.phaseName === "Phase 3")
    .flatMap((task) => task.keywords);
  for (const keyword of EXPECTED_PHASE3_KEYWORDS) {
    if (!declaredKeywords.includes(keyword)) {
      errors.push(`GUARD の Phase 3 に「${keyword}」が宣言されていません`);
    }
  }

  const phase3 = extractSection(content, "### Phase 3");
  if (phase3 === "") {
    errors.push("Phase 3 の本文がありません");
    return errors;
  }
  for (const keyword of EXPECTED_PHASE3_KEYWORDS) {
    if (!phase3.includes(keyword)) errors.push(`Phase 3 本文に「${keyword}」がありません`);
  }
  for (const word of PHASE3_VOCABULARY) {
    if (!phase3.includes(word)) errors.push(`Phase 3 本文に語彙「${word}」がありません`);
  }

  return errors;
}

/**
 * タスクテンプレートの GUARD 契約と本文の整合不備を列挙する（空配列なら整合している）。
 * @param content タスクテンプレート全文
 * @returns 不備メッセージの一覧
 */
function checkTaskTemplate(content: string): string[] {
  const rules = parseGuardBlock(content);
  if (!rules) {
    return ["GUARD ブロックを解釈できませんでした"];
  }
  return [...checkGuardContract(content, rules), ...checkPhase3DecisionUnit(content, rules)];
}

/**
 * ユースケース: 実装計画テンプレートを読み込んで構造検証を実行できること
 * 検証意図: 論点節・決定一覧・状態語彙・配置順・一意性に不備が無いことを確認する
 */
Deno.test("実装計画テンプレートの構造が健全である", async () => {
  const content = await Deno.readTextFile(PLAN_TEMPLATE_URL);
  const errors = checkPlanTemplate(content);
  assertEquals(errors, [], `テンプレート構造の不備:\n${errors.join("\n")}`);
});

/**
 * ユースケース: 計画後見積（再導出）節が記録場所として機能すること
 * 検証意図: 節・必須語彙・配置が揃い、節欠落・H3降格・重複見出しが合格しないことを確認する
 */
Deno.test("計画後見積（再導出）節が語彙と配置を満たす", async () => {
  const content = await Deno.readTextFile(PLAN_TEMPLATE_URL);
  assertEquals(checkPlannedEffortSection(content), []);
  assert(
    checkPlannedEffortSection(content.replace(PLANNED_EFFORT_HEADING, "## 見積")).length > 0,
    "計画後見積節を欠くテンプレートが合格してしまいました",
  );
  // H3降格（### は ## を部分文字列として含むため、行頭一致の検査で検知できること）
  assert(
    checkPlannedEffortSection(content.replace(PLANNED_EFFORT_HEADING, `#${PLANNED_EFFORT_HEADING}`))
      .length > 0,
    "H3へ降格した計画後見積節が合格してしまいました",
  );
  // 重複見出し
  assert(
    checkPlannedEffortSection(`${content}\n${PLANNED_EFFORT_HEADING}\n\n重複節\n`).some((error) =>
      error.includes("個あります")
    ),
    "重複した計画後見積節が合格してしまいました",
  );
});

/**
 * ユースケース: タスクテンプレートの GUARD 契約が本文と整合していること
 * 検証意図: Phase 見出し・H2・メトリクス・Phase 3 キーワードが GUARD と本文の双方に存在することを確認する
 */
Deno.test("タスクテンプレートの GUARD 契約と本文が整合する", async () => {
  const content = await Deno.readTextFile(TASK_TEMPLATE_URL);
  const errors = checkTaskTemplate(content);
  assertEquals(errors, [], `GUARD 整合の不備:\n${errors.join("\n")}`);
});

/**
 * ユースケース: 構造検証が改変・改修前の状態を不合格にできること
 * 検証意図: 論点節・決定一覧・配置順・GUARD キーワード・H2 を壊した入力が合格しない（空洞化していない）ことを確認する
 */
Deno.test("改変されたテンプレートを不合格にできる（検証が空洞化していない）", async () => {
  const plan = await Deno.readTextFile(PLAN_TEMPLATE_URL);
  const task = await Deno.readTextFile(TASK_TEMPLATE_URL);

  assert(
    checkPlanTemplate(plan.replace(DISCUSSION_HEADING, "## 論点（仮見出し）")).length > 0,
    "論点節を欠く計画テンプレートが合格してしまいました",
  );
  assert(
    checkPlanTemplate(plan.replace(DECISIONS_HEADING, "### 決定")).length > 0,
    "決定一覧を欠く計画テンプレートが合格してしまいました",
  );

  const discussion = extractH2Section(plan, DISCUSSION_HEADING);
  const reordered = `${plan.replace(discussion, "").trimEnd()}\n\n${discussion}\n`;
  assert(
    checkPlanTemplate(reordered).some((error) => error.includes("配置")),
    "論点節を末尾へ移動した計画テンプレートが合格してしまいました",
  );

  const guardKeywordRemoved = task.replace(/^\s+- レビュー指摘対応\n/m, "");
  assert(
    checkTaskTemplate(guardKeywordRemoved).some((error) => error.includes("GUARD の Phase 3")),
    "GUARD からキーワードを削除したタスクテンプレートが合格してしまいました",
  );

  const plannedSection = extractH2Section(plan, PLANNED_EFFORT_HEADING);
  const plannedBody = extractBody(plannedSection);
  const plannedEmpty = plan.replace(plannedBody, "\n");
  assert(
    checkPlannedEffortSection(plannedEmpty).some((error) => error.includes("本文が空")),
    "空の計画後見積節が合格してしまいました（本文が空の検知が効いていません）",
  );

  const vocabularyRemoved = plan.replace(
    plannedBody,
    plannedBody.split("凍結").join("確定"),
  );
  assert(
    checkPlannedEffortSection(vocabularyRemoved).some((error) => error.includes("凍結")),
    "語彙を1語削除した計画後見積節が合格してしまいました",
  );

  const plannedMoved = `${plan.replace(plannedSection, "")}\n${plannedSection}\n`;
  assert(
    checkPlannedEffortSection(plannedMoved).some((error) => error.includes("配置")),
    "計画後見積節を末尾へ移動した計画テンプレートが合格してしまいました",
  );

  const bodyKeywordRemoved = task.replace("**[レビュー指摘対応]**", "**[対応]**");
  assert(
    checkTaskTemplate(bodyKeywordRemoved).some((error) => error.includes("Phase 3 本文")),
    "本文からキーワードを削除したタスクテンプレートが合格してしまいました",
  );

  const h2Renamed = task.replace("## 📋 実行タスク一覧", "## 実行タスク一覧");
  assert(
    checkTaskTemplate(h2Renamed).some((error) => error.includes("実行タスク一覧")),
    "H2 を降格したタスクテンプレートが合格してしまいました",
  );
});
