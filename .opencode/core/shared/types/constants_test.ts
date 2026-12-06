import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import {
  findProjectRoot,
  getSkillAssetPath,
  getSkillDirPath,
  getSkillScriptPath,
  PATHS,
  PROJECT_ROOT,
} from "./constants.ts";
import * as windowsPath from "@std/path/windows";
import { join } from "@std/path";

/**
 * constants - PROJECT_ROOT がチェックアウト先ディレクトリ名に依存せず解決されることを検証する。
 * 構造的要求（絶対パスであり直下に .opencode を持つ）で判定し、サンドボックス内の実行にも耐える。
 */
Deno.test("constants - PROJECT_ROOT should be defined", () => {
  assert(
    PROJECT_ROOT.startsWith("/") || /^[A-Za-z]:[\\/]/.test(PROJECT_ROOT),
    `PROJECT_ROOT must be absolute: ${PROJECT_ROOT}`,
  );
});

/**
 * constants - PROJECT_ROOT がハーネス資源の実体を持つ（構造的不変条件）。
 * 原本レイアウトでは `.opencode`、配布レイアウトでは `core/shared/types/constants.ts` を持つ。
 */
Deno.test("constants - PROJECT_ROOT contains the harness resources", async () => {
  const root = PROJECT_ROOT.replace(/[/\\]+$/, "");
  const candidates = [
    `${root}/.opencode`,
    `${root}/core/shared/types/constants.ts`,
  ];
  let found = false;
  for (const candidate of candidates) {
    try {
      const stat = await Deno.stat(candidate);
      if (stat.isDirectory || stat.isFile) {
        found = true;
        break;
      }
    } catch {
      // 次の候補へ
    }
  }
  assert(
    found,
    `PROJECT_ROOT (${PROJECT_ROOT}) must contain .opencode or core/shared/types/constants.ts`,
  );
});

/**
 * constants - PATHS.BUNDLES に全バンドル定義が網羅されていることを検証する。
 * オンボーディング、Git、メタ、開発、管理の5バンドルが全て定義されていることを確認する。
 * （SYSTEM は実体バンドルが存在しないため廃止済み）
 */
Deno.test("constants - PATHS should have complete bundle definitions", () => {
  const bundles = PATHS.BUNDLES;
  assertEquals(bundles.ONBOARDING, "workspace-bundle");
  assertEquals(bundles.GIT, "git-bundle");
  assertEquals(bundles.META, "meta-bundle");
  assertEquals(bundles.DEVELOPMENT, "development-bundle");
  assertEquals(bundles.MANAGEMENT, "management-bundle");
});

/**
 * constants - PATHS オブジェクトのルートパス定義が正しいことを検証する。
 * SKILLS_ROOT, SCRIPTS の各パスが期待値を満たすことを確認する。
 */
Deno.test("constants - PATHS should have correct root paths", () => {
  assertEquals(PATHS.SKILLS_ROOT, ".opencode/skills/bundles");
  assertEquals(PATHS.SCRIPTS, "scripts");
});

/**
 * constants - getSkillDirPath が全バンドルに対して正しいパスを返すことを検証する。
 * 各バンドル名とスキル名を結合したパスが生成されることを確認する。
 */
Deno.test("constants - getSkillDirPath should return correct path for all bundles", () => {
  for (const bundle of Object.values(PATHS.BUNDLES)) {
    const path = getSkillDirPath(bundle, "test-skill");
    assertStringIncludes(path, `.opencode/skills/bundles/${bundle}/test-skill`);
  }
});

/**
 * constants - getSkillScriptPath がスキルスクリプトへの正しいパスを返すことを検証する。
 * バンドル・スキル・スクリプト名を連結したパスが生成されることを確認する。
 */
Deno.test("constants - getSkillScriptPath should return correct path", () => {
  const path = getSkillScriptPath("workspace-bundle", "test-skill", "run.ts");
  assertStringIncludes(path, ".opencode/skills/bundles/workspace-bundle/test-skill/scripts/run.ts");
});

/**
 * constants - getSkillAssetPath がアセットディレクトリおよび個別アセットファイルへの
 * パスを正しく返すことを検証する。引数あり・なしの両方を確認する。
 */
Deno.test("constants - getSkillAssetPath should return correct path (with and without asset name)", () => {
  // 引数なし
  const dirPath = getSkillAssetPath("workspace-bundle", "test-skill");
  assertStringIncludes(dirPath, ".opencode/skills/bundles/workspace-bundle/test-skill/assets");

  // 引数あり
  const filePath = getSkillAssetPath("workspace-bundle", "test-skill", "image.png");
  assertStringIncludes(
    filePath,
    ".opencode/skills/bundles/workspace-bundle/test-skill/assets/image.png",
  );
});

// findProjectRoot のテストケース (WP #905: 厳格 CWD 非依存)

/**
 * ユースケース: 環境変数 HARNESS_WORKSPACE_ROOT が指定されている場合
 * 検証意図: 他の解決（モジュール位置走査）より優先され、statSync が呼ばれないことを確認する。
 */
Deno.test("constants - findProjectRoot: 1. 環境変数 HARNESS_WORKSPACE_ROOT を最優先する", () => {
  const root = findProjectRoot({
    envGetter: (
      key: string,
    ) => (key === "HARNESS_WORKSPACE_ROOT" ? "/global/harness/workspace" : undefined),
    statSync: () => {
      throw new Error("should not stat");
    },
    importMetaUrl: "file:///some/path/.opencode/core/shared/types/constants.ts",
  });
  assertEquals(root, "/global/harness/workspace");
});

/**
 * ユースケース: 原本リポジトリのレイアウト（<repo>/.opencode/core/...）で実行する場合
 * 検証意図: モジュール位置アンカーからインストールルート <repo>/.opencode を検出し、
 * PROJECT_ROOT を <repo> として解決することを確認する。
 */
Deno.test("constants - findProjectRoot: 2. 原本レイアウトではモジュール位置から <repo> を解決する", () => {
  const root = findProjectRoot({
    envGetter: () => undefined,
    statSync: (path: string) => {
      if (path === "/my/repo/.opencode/core/shared/types/constants.ts") {
        return { isFile: true };
      }
      throw new Deno.errors.NotFound("not found");
    },
    importMetaUrl: "file:///my/repo/.opencode/core/shared/types/constants.ts",
  });
  assertEquals(root, "/my/repo");
});

/**
 * ユースケース: 配布先レイアウト（~/.harness/core/...）で実行する場合
 * 検証意図: モジュール位置アンカーからインストールルート ~/.harness を検出し、
 * PROJECT_ROOT を ~/.harness として解決することを確認する（従来は ~ に誤解決していた）。
 */
Deno.test("constants - findProjectRoot: 3. 配布レイアウトでは ~/.harness を解決する", () => {
  const root = findProjectRoot({
    envGetter: () => undefined,
    statSync: (path: string) => {
      if (path === "/home/user/.harness/core/shared/types/constants.ts") {
        return { isFile: true };
      }
      throw new Deno.errors.NotFound("not found");
    },
    importMetaUrl: "file:///home/user/.harness/core/shared/types/constants.ts",
  });
  assertEquals(root, "/home/user/.harness");
});

/**
 * ユースケース: アンカーとなる constants.ts を検出できない場合
 * 検証意図: importMetaUrl から4階層上へ決定的にフォールバックすることを確認する。
 */
Deno.test("constants - findProjectRoot: 4. アンカー不在時は importMetaUrl から4階層上へフォールバックする", () => {
  const root = findProjectRoot({
    envGetter: () => undefined,
    statSync: () => {
      throw new Deno.errors.NotFound("not found");
    },
    importMetaUrl: "file:///absolute/path/to/harness/.opencode/core/shared/types/constants.ts",
  });
  assertEquals(root, "/absolute/path/to/harness");
});

/**
 * ユースケース: CWD 非依存の回帰防止
 * 検証意図: constants.ts が Deno.cwd() / cwdGetter を参照しないことを静的に確認する。
 */
Deno.test("constants - findProjectRoot: 5. CWD を参照しない（回帰ガード）", () => {
  const source = Deno.readTextFileSync(new URL("./constants.ts", import.meta.url));
  assert(!source.includes("Deno.cwd("), "constants.ts must not reference Deno.cwd(");
  assert(!source.includes("cwdGetter"), "constants.ts must not reference cwdGetter");
});

/**
 * ユースケース: Windows 環境で実行する場合
 * 検証意図: Windows 用パス操作を注入すると `C:\\` 形式のアンカーでもインストールルートを解決できることを確認する。
 */
Deno.test("constants - findProjectRoot: 6. Windows パスでもアンカー解決できる", () => {
  const root = findProjectRoot({
    envGetter: () => undefined,
    statSync: (path: string) => {
      if (path === "C:\\repo\\.opencode\\core\\shared\\types\\constants.ts") {
        return { isFile: true };
      }
      throw new Deno.errors.NotFound("not found");
    },
    importMetaUrl: "file:///C:/repo/.opencode/core/shared/types/constants.ts",
    pathOps: windowsPath,
  });
  assertEquals(root, "C:\\repo");
});

/**
 * ユースケース: 実行場所（CWD）を変えて同じモジュールを読み込む場合
 * 検証意図: 子プロセスの CWD を変えても PROJECT_ROOT が同一値になることを挙動として確認する。
 */
Deno.test("constants - findProjectRoot: 7. CWD を変えても同じ PROJECT_ROOT を返す", () => {
  const tempCwd = Deno.makeTempDirSync({ prefix: "phase-gate-cwd-" });
  const constantsUrl = new URL("./constants.ts", import.meta.url).href;
  const configPath = join(PROJECT_ROOT, "deno.json");
  const runFrom = (cwd: string): { code: number; stdout: string } => {
    const command = new Deno.Command(Deno.execPath(), {
      args: [
        "eval",
        "--config",
        configPath,
        `import { PROJECT_ROOT } from "${constantsUrl}"; console.log(PROJECT_ROOT);`,
      ],
      cwd,
      stdout: "piped",
      stderr: "piped",
    });
    const output = command.outputSync();
    return { code: output.code, stdout: new TextDecoder().decode(output.stdout).trim() };
  };
  try {
    const fromRepo = runFrom(PROJECT_ROOT);
    const fromTemp = runFrom(tempCwd);
    assertEquals(fromRepo.code, 0);
    assertEquals(fromTemp.code, 0);
    assertEquals(fromTemp.stdout, fromRepo.stdout);
    assertEquals(fromRepo.stdout, PROJECT_ROOT);
  } finally {
    Deno.removeSync(tempCwd, { recursive: true });
  }
});
