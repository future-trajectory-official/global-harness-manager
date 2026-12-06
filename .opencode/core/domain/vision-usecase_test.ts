import { assertEquals, assertStringIncludes, assertThrows } from "@std/assert";
import type { Outcomes, VisionIdentifier, VisionStatement } from "./types.ts";
import { formatVisionBody, formatVisionComment, visionUseCase } from "./vision-usecase.ts";
import type { ChangeReason } from "./types.ts";

function makeIdentifier(overrides?: Partial<VisionIdentifier>): VisionIdentifier {
  return {
    scope: { owner: "my-org", repository: "my-repo" },
    title: { value: "Test Vision" },
    id: "vision-1",
    describe: () => ({ summary: "describe", steps: [] }),
    ...overrides,
  };
}

function makeStatement(overrides?: Partial<VisionStatement>): VisionStatement {
  return {
    targetAudience: "AIを活用した開発初心者",
    value: "クローンするだけで環境が整う",
    differentiator: "教育的協働で成長させる",
    ...overrides,
  };
}

function makeOutcomes(): Outcomes {
  return { items: [{ title: "Zero-setup", description: "クローンするだけで環境が整う" }] };
}

function makeReason(description = "Strategy change"): ChangeReason {
  return { description };
}

Deno.test("visionUseCase - establish should return Plan with search + create + comment", () => {
  const plan = visionUseCase.establish(makeIdentifier(), makeStatement(), makeOutcomes());
  assertEquals(plan.summary, "Establish vision: Test Vision");
  assertEquals(plan.steps.length, 4);
  assertEquals(plan.steps[0].entity, "Scope");
  assertEquals(plan.steps[0].operation, "resolve");
  assertEquals(plan.steps[1].entity, "Vision");
  assertEquals(plan.steps[1].operation, "search");
  assertEquals(plan.steps[1].params.labelType, "Vision");
  assertEquals(plan.steps[2].entity, "Vision");
  assertEquals(plan.steps[2].operation, "create");
  assertEquals(plan.steps[2].params.title, "Test Vision");
  assertEquals(plan.steps[3].entity, "Vision");
  assertEquals(plan.steps[3].operation, "comment");
});

Deno.test("visionUseCase - establish body should be history table (L2 spec)", () => {
  const plan = visionUseCase.establish(makeIdentifier(), makeStatement(), makeOutcomes());
  const body = plan.steps[2].params.body as string;
  assertStringIncludes(body, "## History");
  assertStringIncludes(body, "| 日付 | バージョン | 概要 |");
  assertStringIncludes(body, "| 1 |");
});

Deno.test("visionUseCase - establish comment should be versioned content (L2 spec)", () => {
  const plan = visionUseCase.establish(makeIdentifier(), makeStatement(), makeOutcomes());
  const comment = plan.steps[3].params.body as string;
  assertStringIncludes(comment, "# Version: 1");
  assertStringIncludes(comment, "## Statement");
  assertStringIncludes(comment, "### Target");
  assertStringIncludes(comment, "### Value");
  assertStringIncludes(comment, "### Differentiator");
  assertStringIncludes(comment, "## Outcome");
  assertStringIncludes(comment, "### Zero-setup");
});

Deno.test("visionUseCase - establish should throw for empty title", () => {
  assertThrows(
    () =>
      visionUseCase.establish(
        makeIdentifier({ title: { value: "" } }),
        makeStatement(),
        makeOutcomes(),
      ),
    Error,
    "INVALID_INPUT",
  );
});

Deno.test("visionUseCase - establish should throw for missing statement fields", () => {
  assertThrows(
    () =>
      visionUseCase.establish(
        makeIdentifier(),
        makeStatement({ targetAudience: "" }),
        makeOutcomes(),
      ),
    Error,
    "INVALID_INPUT",
  );
});

Deno.test("visionUseCase - pivot should return Plan with update + comment", () => {
  const plan = visionUseCase.pivot(
    makeIdentifier(),
    makeStatement(),
    makeOutcomes(),
    makeReason(),
    2,
  );
  assertEquals(plan.summary, "Pivot vision: Test Vision");
  assertEquals(plan.steps.length, 3);
  assertEquals(plan.steps[0].entity, "Scope");
  assertEquals(plan.steps[0].operation, "resolve");
  assertEquals(plan.steps[1].entity, "Vision");
  assertEquals(plan.steps[1].operation, "update");
  assertStringIncludes(plan.steps[1].params.bodyAppend as string, "| 2 | Strategy change |");
  assertEquals(plan.steps[2].entity, "Vision");
  assertEquals(plan.steps[2].operation, "comment");
});

/** AC6: Vision の pivot が指定バージョンを履歴行とコメントに反映することを確認する。 */
Deno.test("visionUseCase - pivot should honor the given nextVersion as sequential versions", () => {
  for (const version of [2, 3, 12]) {
    const plan = visionUseCase.pivot(
      makeIdentifier(),
      makeStatement(),
      makeOutcomes(),
      makeReason(),
      version,
    );
    const historyLine = plan.steps[1].params.bodyAppend as string;
    const comment = plan.steps[2].params.body as string;

    const rowVersion = historyLine.match(/^\| \d{4}-\d{2}-\d{2} \| (\d+) \|/)?.[1];
    const commentVersion = comment.match(/^# Version: (\d+)/)?.[1];

    assertEquals(rowVersion, String(version));
    assertEquals(commentVersion, String(version));
  }
});

/** AC6: Vision の pivot も 1 以下の nextVersion を拒否することを確認する（配線の検証）。 */
Deno.test("visionUseCase - pivot should reject invalid nextVersion", () => {
  for (const invalid of [1, 0, -1, 2.5]) {
    assertThrows(
      () =>
        visionUseCase.pivot(
          makeIdentifier(),
          makeStatement(),
          makeOutcomes(),
          makeReason(),
          invalid,
        ),
      Error,
      "INVALID_INPUT: Vision nextVersion",
    );
  }
});

Deno.test("visionUseCase - pivot should throw for empty reason", () => {
  assertThrows(
    () => visionUseCase.pivot(makeIdentifier(), makeStatement(), makeOutcomes(), makeReason(""), 2),
    Error,
    "INVALID_INPUT",
  );
});

Deno.test("visionUseCase - pivot should throw for undefined id", () => {
  assertThrows(
    () =>
      visionUseCase.pivot(
        makeIdentifier({ id: undefined }),
        makeStatement(),
        makeOutcomes(),
        makeReason(),
        2,
      ),
    Error,
    "INVALID_INPUT",
  );
});

Deno.test("visionUseCase - find should return Plan with view step", () => {
  const plan = visionUseCase.find(makeIdentifier());
  assertEquals(plan.summary, "Find vision: Test Vision");
  assertEquals(plan.steps[0].entity, "Scope");
  assertEquals(plan.steps[0].operation, "resolve");
  assertEquals(plan.steps[1].entity, "Vision");
  assertEquals(plan.steps[1].operation, "view");
});

Deno.test("visionUseCase - find should return search step when id is undefined", () => {
  const plan = visionUseCase.find(makeIdentifier({ id: undefined }));
  assertEquals(plan.summary, "Find vision: Test Vision");
  assertEquals(plan.steps[0].entity, "Scope");
  assertEquals(plan.steps[0].operation, "resolve");
  assertEquals(plan.steps[1].entity, "Vision");
  assertEquals(plan.steps[1].operation, "search");
  assertEquals(plan.steps[1].params.labelType, "Vision");
});

Deno.test("visionUseCase - find should throw for empty title", () => {
  assertThrows(
    () => visionUseCase.find(makeIdentifier({ title: { value: "" } })),
    Error,
    "INVALID_INPUT",
  );
});

Deno.test("formatVisionComment - should generate L2-compliant comment body", () => {
  const comment = formatVisionComment(makeStatement(), makeOutcomes(), 1);
  assertStringIncludes(comment, "# Version: 1");
  assertStringIncludes(comment, "### Target\n\nAIを活用した開発初心者");
  assertStringIncludes(comment, "### Value\n\nクローンするだけで環境が整う");
  assertStringIncludes(comment, "### Differentiator\n\n教育的協働で成長させる");
  assertStringIncludes(comment, "### Zero-setup\n\nクローンするだけで環境が整う");
});

Deno.test("formatVisionComment - should include Elevator Pitch and Passion when provided", () => {
  const statement = makeStatement({
    elevatorPitch: "誰もが即座に規律あるAI協働開発を始められるようにする",
    passion: "AIを単なる作業の丸投げ先にしないという強い思い",
  });
  const comment = formatVisionComment(statement, makeOutcomes(), 1);
  assertStringIncludes(comment, "## Elevator Pitch");
  assertStringIncludes(comment, "誰もが即座に規律あるAI協働開発を始められるようにする");
  assertStringIncludes(comment, "## Passion");
  assertStringIncludes(comment, "AIを単なる作業の丸投げ先にしないという強い思い");
  assertStringIncludes(comment, "## Statement");
});

Deno.test("formatVisionBody - should generate history table with initial entry", () => {
  const body = formatVisionBody();
  assertStringIncludes(body, "## History");
  assertStringIncludes(body, "| 日付 | バージョン | 概要 |");
  assertStringIncludes(body, "| 1 | プロジェクト開始 |");
});
