import { assertEquals, assertInstanceOf, assertStringIncludes } from "@std/assert";
import { join } from "@std/path";
import { PROJECT_ROOT } from "../types/constants.ts";

// --- AC-1: SKILL.md リンク抽出 ---

/**
 * extractLinksFromSkillMd - SKILL.md から `[text](path)` 形式のリンクを正しく抽出できることを検証する。
 * 基本的なリンク、複数リンク、テキスト内のリンクがすべて取得されることを確認する。
 */
Deno.test("extractLinksFromSkillMd - should extract [text](path) links from SKILL.md content", async () => {
  const { extractLinksFromSkillMd } = await import("./phase-gate.ts");
  const content = [
    "# Test Skill",
    "",
    "参照: [guide](references/guide.md)",
    "詳細: [template](assets/template.md)",
    "複数: [doc1](references/doc1.md) と [doc2](references/doc2.md)",
  ].join("\n");

  const links = extractLinksFromSkillMd(content);
  assertEquals(links.length, 4);
  assertStringIncludes(links[0], "references/guide.md");
  assertStringIncludes(links[1], "assets/template.md");
});

/**
 * extractLinksFromSkillMd - URL（http://, https://）が除外されることを検証する。
 * 外部URLはガードレールの対象外であるため、抽出結果に含まれないことを確認する。
 */
Deno.test("extractLinksFromSkillMd - should exclude URL links", async () => {
  const { extractLinksFromSkillMd } = await import("./phase-gate.ts");
  const content = [
    "# Test Skill",
    "",
    "参照: [guide](references/guide.md)",
    "外部: [deno](https://deno.land)",
    "API: [api](http://example.com/api)",
  ].join("\n");

  const links = extractLinksFromSkillMd(content);
  assertEquals(links.length, 1);
  assertEquals(links[0], "references/guide.md");
});

/**
 * extractLinksFromSkillMd - アンカーのみのリンク（#section）が除外されることを検証する。
 * 同一ファイル内のアンカー参照はファイル読了の対象外であることを確認する。
 */
Deno.test("extractLinksFromSkillMd - should exclude anchor-only links", async () => {
  const { extractLinksFromSkillMd } = await import("./phase-gate.ts");
  const content = [
    "# Test Skill",
    "",
    "参照: [guide](references/guide.md)",
    "見出し: [section](#section-name)",
  ].join("\n");

  const links = extractLinksFromSkillMd(content);
  assertEquals(links.length, 1);
  assertEquals(links[0], "references/guide.md");
});

/**
 * extractLinksFromSkillMd - 画像リンク `![alt](path)` が除外されることを検証する。
 * 画像リソースはテキスト読了の対象外であることを確認する。
 */
Deno.test("extractLinksFromSkillMd - should exclude image links", async () => {
  const { extractLinksFromSkillMd } = await import("./phase-gate.ts");
  const content = [
    "# Test Skill",
    "",
    "![screenshot](assets/screenshot.png)",
    "参照: [guide](references/guide.md)",
    "![icon](assets/icon.svg)",
  ].join("\n");

  const links = extractLinksFromSkillMd(content);
  assertEquals(links.length, 1);
  assertEquals(links[0], "references/guide.md");
});

/**
 * extractLinksFromSkillMd - SKILL.md 内にリンクがない場合、空配列を返すことを検証する。
 * リンクがないスキルはガードレールを通過可能であることを確認する。
 */
Deno.test("extractLinksFromSkillMd - should return empty array when no links exist", async () => {
  const { extractLinksFromSkillMd } = await import("./phase-gate.ts");
  const content = "# Just a title\n\nSome text without links.";

  const links = extractLinksFromSkillMd(content);
  assertEquals(links.length, 0);
});

// --- AC-2: 参照パス解決 ---

/**
 * resolveReferencePath - 相対パスがスキルディレクトリ基準で解決されることを検証する。
 */
Deno.test("resolveReferencePath - should resolve relative path from skill directory", async () => {
  const { resolveReferencePath } = await import("./phase-gate.ts");
  const skillDir = join(
    PROJECT_ROOT,
    ".opencode",
    "skills",
    "bundles",
    "management-bundle",
    "session-planning",
  );
  const result = resolveReferencePath("./references/guide.md", skillDir, PROJECT_ROOT);
  assertEquals(result, join(skillDir, "references", "guide.md"));
});

/**
 * resolveReferencePath - 絶対パス（/.opencode/...）がプロジェクトルート基準で解決されることを検証する。
 */
Deno.test("resolveReferencePath - should resolve absolute path from project root", async () => {
  const { resolveReferencePath } = await import("./phase-gate.ts");
  const skillDir = join(
    PROJECT_ROOT,
    ".opencode",
    "skills",
    "bundles",
    "some-bundle",
    "some-skill",
  );
  const result = resolveReferencePath(
    "/.opencode/guides/backlog-guidelines.md",
    skillDir,
    PROJECT_ROOT,
  );
  assertEquals(result, join(PROJECT_ROOT, ".opencode", "guides", "backlog-guidelines.md"));
});

/**
 * resolveReferencePath - パスにアンカーが含まれる場合、アンカーを除去してファイルパスを返すことを検証する。
 */
Deno.test("resolveReferencePath - should strip anchor from path", async () => {
  const { resolveReferencePath } = await import("./phase-gate.ts");
  const skillDir = join(
    PROJECT_ROOT,
    ".opencode",
    "skills",
    "bundles",
    "some-bundle",
    "some-skill",
  );
  const result = resolveReferencePath("./references/guide.md#section-1", skillDir, PROJECT_ROOT);
  assertEquals(result, join(skillDir, "references", "guide.md"));
});

/**
 * resolveReferencePath - ./ なしの相対パスも正しく解決されることを検証する。
 */
Deno.test("resolveReferencePath - should resolve relative path without ./ prefix", async () => {
  const { resolveReferencePath } = await import("./phase-gate.ts");
  const skillDir = join(
    PROJECT_ROOT,
    ".opencode",
    "skills",
    "bundles",
    "management-bundle",
    "session-planning",
  );
  const result = resolveReferencePath("references/guide.md", skillDir, PROJECT_ROOT);
  assertEquals(result, join(skillDir, "references", "guide.md"));
});

// --- AC-3: 読了状態検証 ---

/**
 * checkReadStatus - 未読ファイルがある場合、その一覧を返すことを検証する。
 */
Deno.test("checkReadStatus - should return unread files when some files are not in read log", async () => {
  const { checkReadStatus } = await import("./phase-gate.ts");
  const allFiles = [
    join(PROJECT_ROOT, ".opencode", "core", "phase-gate.ts"),
    join(PROJECT_ROOT, ".opencode", "core", "logger.ts"),
    join(PROJECT_ROOT, ".opencode", "management", "backlog-guidelines.md"),
  ];
  const readLog: Record<string, string[]> = {
    "some-skill": [
      join(PROJECT_ROOT, ".opencode", "core", "phase-gate.ts"),
    ],
  };

  const unread = checkReadStatus(allFiles, readLog, "some-skill");
  assertEquals(unread.length, 2);
  assertStringIncludes(unread[0], "logger.ts");
  assertStringIncludes(unread[1], "backlog-guidelines.md");
});

/**
 * checkReadStatus - 全ファイルが読了済みの場合、空配列を返すことを検証する。
 */
Deno.test("checkReadStatus - should return empty array when all files are read", async () => {
  const { checkReadStatus } = await import("./phase-gate.ts");
  const allFiles = [
    join(PROJECT_ROOT, ".opencode", "core", "phase-gate.ts"),
  ];
  const readLog: Record<string, string[]> = {
    "some-skill": [
      join(PROJECT_ROOT, ".opencode", "core", "phase-gate.ts"),
    ],
  };

  const unread = checkReadStatus(allFiles, readLog, "some-skill");
  assertEquals(unread.length, 0);
});

/**
 * checkReadStatus - readLog に対象スキルのエントリがない場合、全ファイルを未読扱いすることを検証する。
 */
Deno.test("checkReadStatus - should treat all files as unread when skill has no read log entry", async () => {
  const { checkReadStatus } = await import("./phase-gate.ts");
  const allFiles = [
    join(PROJECT_ROOT, ".opencode", "core", "phase-gate.ts"),
    join(PROJECT_ROOT, ".opencode", "core", "logger.ts"),
  ];
  const readLog: Record<string, string[]> = {};

  const unread = checkReadStatus(allFiles, readLog, "some-skill");
  assertEquals(unread.length, 2);
});

/**
 * checkReadStatus - readLog が空オブジェクトの場合、全ファイルを未読扱いすることを検証する。
 */
Deno.test("checkReadStatus - should treat all files as unread when readLog is empty", async () => {
  const { checkReadStatus } = await import("./phase-gate.ts");
  const allFiles = [
    join(PROJECT_ROOT, ".opencode", "core", "phase-gate.ts"),
  ];
  const readLog: Record<string, string[]> = {};

  const unread = checkReadStatus(allFiles, readLog, "some-skill");
  assertEquals(unread.length, 1);
});

/**
 * checkReadStatus - リンクがない（allFiles が空）の場合、空配列を返すことを検証する。
 */
Deno.test("checkReadStatus - should return empty array when no files are referenced", async () => {
  const { checkReadStatus } = await import("./phase-gate.ts");
  const allFiles: string[] = [];
  const readLog: Record<string, string[]> = {};

  const unread = checkReadStatus(allFiles, readLog, "some-skill");
  assertEquals(unread.length, 0);
});

// --- AC-4: エラーハンドリング ---

/**
 * resolveSkillDir - 存在しないスキル名の場合、null を返すことを検証する。
 */
Deno.test("resolveSkillDir - should return null for non-existent skill name", async () => {
  const { resolveSkillDir } = await import("./phase-gate.ts");
  const homeDir = Deno.makeTempDirSync({ prefix: "phase-gate-home-" });
  try {
    const result = await resolveSkillDir("non-existent-skill-name-xyz", {
      projectRoot: PROJECT_ROOT,
      homeDir,
    });
    assertEquals(result, null);
  } finally {
    Deno.removeSync(homeDir, { recursive: true });
  }
});

/**
 * resolveSkillDir - 存在するスキル名の場合、そのディレクトリパスを返すことを検証する。
 */
Deno.test("resolveSkillDir - should return skill directory for existing skill", async () => {
  const { resolveSkillDir } = await import("./phase-gate.ts");
  const homeDir = Deno.makeTempDirSync({ prefix: "phase-gate-home-" });
  try {
    const result = await resolveSkillDir("session-planning", {
      projectRoot: PROJECT_ROOT,
      homeDir,
    });
    assertEquals(
      result,
      join(PROJECT_ROOT, ".opencode", "skills", "bundles", "management-bundle", "session-planning"),
    );
  } finally {
    Deno.removeSync(homeDir, { recursive: true });
  }
});

// --- AC-5: CLI統合 ---

/**
 * parseCliArgs - --step 引数を正しくパースできることを検証する。
 */
Deno.test("parseCliArgs - should parse --step argument", async () => {
  const { parseCliArgs } = await import("./phase-gate.ts");
  const args = ["--step", "session-planning"];
  const result = parseCliArgs(args);
  assertEquals(result.step, "session-planning");
});

/**
 * parseCliArgs - --step が未指定の場合、エラーをスローすることを検証する。
 */
Deno.test("parseCliArgs - should throw error when --step is missing", async () => {
  const { parseCliArgs } = await import("./phase-gate.ts");
  const args: string[] = [];
  try {
    parseCliArgs(args);
    throw new Error("Should have thrown");
  } catch (e) {
    assertInstanceOf(e, Error);
    assertStringIncludes((e as Error).message, "--step");
  }
});

// --- AC-2（WP #905）: スキル探索の複合化 ---

/**
 * テスト用に指定ルート配下へ SKILL.md を持つスキルディレクトリを作成する。
 * @param root ルートディレクトリ
 * @param relativePath ルートからの相対パス
 * @returns 作成したスキルディレクトリの絶対パス
 */
function createSkillDir(root: string, relativePath: string): string {
  const dir = join(root, relativePath);
  Deno.mkdirSync(dir, { recursive: true });
  Deno.writeTextFileSync(join(dir, "SKILL.md"), "# test skill\n");
  return dir;
}

/**
 * 一時的な projectRoot / homeDir を用意し、必ず後始末する。
 * @param fn テスト本体
 */
async function withTempRoots(
  fn: (roots: { projectRoot: string; homeDir: string }) => Promise<void>,
): Promise<void> {
  const projectRoot = Deno.makeTempDirSync({ prefix: "phase-gate-project-" });
  const homeDir = Deno.makeTempDirSync({ prefix: "phase-gate-home-" });
  try {
    await fn({ projectRoot, homeDir });
  } finally {
    await Promise.allSettled([
      Deno.remove(projectRoot, { recursive: true }),
      Deno.remove(homeDir, { recursive: true }),
    ]);
  }
}

/**
 * ユースケース: リポジトリ内の bundle 配下スキルを解決できること
 * 検証意図: <repo>/.opencode/skills/bundles/<bundle>/<name> を探索できることを確認する。
 */
Deno.test("resolveSkillDir - resolves skill from local bundle layout", async () => {
  const { resolveSkillDir } = await import("./phase-gate.ts");
  await withTempRoots(async ({ projectRoot, homeDir }) => {
    const expected = createSkillDir(
      projectRoot,
      join(".opencode", "skills", "bundles", "management-bundle", "local-bundle-skill"),
    );
    const result = await resolveSkillDir("local-bundle-skill", { projectRoot, homeDir });
    assertEquals(result, expected);
  });
});

/**
 * ユースケース: リポジトリ直置きスキルを解決できること
 * 検証意図: <repo>/.opencode/skills/<name> を探索できることを確認する（comfyui 型レイアウト）。
 */
Deno.test("resolveSkillDir - resolves skill from local direct layout", async () => {
  const { resolveSkillDir } = await import("./phase-gate.ts");
  await withTempRoots(async ({ projectRoot, homeDir }) => {
    const expected = createSkillDir(projectRoot, join(".opencode", "skills", "local-direct-skill"));
    const result = await resolveSkillDir("local-direct-skill", { projectRoot, homeDir });
    assertEquals(result, expected);
  });
});

/**
 * ユースケース: グローバル層のスキルを解決できること
 * 検証意図: ~/.harness/skills/bundles/<bundle>/<name> を探索できることを確認する。
 */
Deno.test("resolveSkillDir - resolves skill from global harness layout", async () => {
  const { resolveSkillDir } = await import("./phase-gate.ts");
  await withTempRoots(async ({ projectRoot, homeDir }) => {
    const expected = createSkillDir(
      homeDir,
      join(".harness", "skills", "bundles", "management-bundle", "global-layout-skill"),
    );
    const result = await resolveSkillDir("global-layout-skill", { projectRoot, homeDir });
    assertEquals(result, expected);
  });
});

/**
 * ユースケース: グローバル層の実体が `global-` 接頭辞付きである場合
 * 検証意図: 素の名前で呼んでも `global-<name>` を解決できることを確認する（両建て探索）。
 */
Deno.test("resolveSkillDir - resolves global skill when caller uses an unprefixed name", async () => {
  const { resolveSkillDir } = await import("./phase-gate.ts");
  await withTempRoots(async ({ projectRoot, homeDir }) => {
    const expected = createSkillDir(
      homeDir,
      join(".harness", "skills", "bundles", "management-bundle", "global-prefixed-skill"),
    );
    const result = await resolveSkillDir("prefixed-skill", { projectRoot, homeDir });
    assertEquals(result, expected);
  });
});

/**
 * ユースケース: グローバル名（global-<name>）で呼ばれ、ローカルに素の名前がある場合
 * 検証意図: ローカルの素の名前へフォールバックして解決できることを確認する。
 */
Deno.test("resolveSkillDir - resolves local skill when caller uses a global-prefixed name", async () => {
  const { resolveSkillDir } = await import("./phase-gate.ts");
  await withTempRoots(async ({ projectRoot, homeDir }) => {
    const expected = createSkillDir(projectRoot, join(".opencode", "skills", "skill-x"));
    const result = await resolveSkillDir("global-skill-x", { projectRoot, homeDir });
    assertEquals(result, expected);
  });
});

/**
 * ユースケース: 同名スキルがローカルとグローバルの両方に存在する場合
 * 検証意図: ローカル優先（first-wins）で解決されることを確認する。
 */
Deno.test("resolveSkillDir - prefers local skill over global one with the same name", async () => {
  const { resolveSkillDir } = await import("./phase-gate.ts");
  await withTempRoots(async ({ projectRoot, homeDir }) => {
    const local = createSkillDir(
      projectRoot,
      join(".opencode", "skills", "bundles", "management-bundle", "duplicate-skill"),
    );
    createSkillDir(
      homeDir,
      join(".harness", "skills", "bundles", "management-bundle", "duplicate-skill"),
    );
    const result = await resolveSkillDir("duplicate-skill", { projectRoot, homeDir });
    assertEquals(result, local);
  });
});

/**
 * ユースケース: ローカル bundle とローカル直置きの双方に同名スキルがある場合
 * 検証意図: bundle が直置きより優先されることを確認する（探索順序の固定）。
 */
Deno.test("resolveSkillDir - prefers local bundle over local direct layout", async () => {
  const { resolveSkillDir } = await import("./phase-gate.ts");
  await withTempRoots(async ({ projectRoot, homeDir }) => {
    const bundleSkill = createSkillDir(
      projectRoot,
      join(".opencode", "skills", "bundles", "git-bundle", "order-skill"),
    );
    createSkillDir(projectRoot, join(".opencode", "skills", "order-skill"));
    const result = await resolveSkillDir("order-skill", { projectRoot, homeDir });
    assertEquals(result, bundleSkill);
  });
});

/**
 * ユースケース: ローカル直置きとグローバル bundle の双方に同名スキルがある場合
 * 検証意図: ローカル直置きがグローバルより優先されることを確認する（探索順序の固定）。
 */
Deno.test("resolveSkillDir - prefers local direct layout over global bundle", async () => {
  const { resolveSkillDir } = await import("./phase-gate.ts");
  await withTempRoots(async ({ projectRoot, homeDir }) => {
    const local = createSkillDir(projectRoot, join(".opencode", "skills", "order-global-skill"));
    createSkillDir(
      homeDir,
      join(".harness", "skills", "bundles", "management-bundle", "order-global-skill"),
    );
    const result = await resolveSkillDir("order-global-skill", { projectRoot, homeDir });
    assertEquals(result, local);
  });
});

/**
 * ユースケース: どこにもスキルが存在しない場合
 * 検証意図: 例外を投げず null を返すことを確認する。
 */
Deno.test("resolveSkillDir - returns null when skill is absent in local and global", async () => {
  const { resolveSkillDir } = await import("./phase-gate.ts");
  await withTempRoots(async ({ projectRoot, homeDir }) => {
    const result = await resolveSkillDir("absent-skill-xyz", { projectRoot, homeDir });
    assertEquals(result, null);
  });
});

/**
 * ユースケース: ホームディレクトリが解決できない場合
 * 検証意図: グローバル候補をスキップし、例外を投げず null を返すことを確認する。
 */
Deno.test("resolveSkillDir - skips global candidates when homeDir is empty", async () => {
  const { resolveSkillDir } = await import("./phase-gate.ts");
  await withTempRoots(async ({ projectRoot, homeDir }) => {
    createSkillDir(
      homeDir,
      join(".harness", "skills", "bundles", "management-bundle", "home-only-skill"),
    );
    const result = await resolveSkillDir("home-only-skill", { projectRoot, homeDir: "" });
    assertEquals(result, null);
  });
});
