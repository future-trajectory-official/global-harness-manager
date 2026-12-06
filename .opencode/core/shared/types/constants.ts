import { basename, dirname, fromFileUrl, join, resolve } from "@std/path";

/** インストールルートからモジュール自身までの相対セグメント */
const MODULE_RELATIVE_SEGMENTS = ["core", "shared", "types", "constants.ts"] as const;

/** 原本リポジトリ直下のインストールディレクトリ名 */
const LOCAL_INSTALL_DIR_NAME = ".opencode";

/**
 * パス操作の集合。OS 差異を吸収しつつ、テストで Windows 実装を注入できるようにする。
 */
export interface PathOps {
  /** パスの末尾要素を返す */
  basename: (path: string) => string;
  /** 親ディレクトリを返す */
  dirname: (path: string) => string;
  /** file URL をパスへ変換する */
  fromFileUrl: (url: string | URL) => string;
  /** パスを結合する */
  join: (...paths: string[]) => string;
  /** パスを絶対パスへ正規化する */
  resolve: (...paths: string[]) => string;
}

const DEFAULT_PATH_OPS: PathOps = { basename, dirname, fromFileUrl, join, resolve };

/**
 * モジュール位置アンカーからハーネスのインストールルートを上方探索で特定する。
 * `core/shared/types/constants.ts` を含むディレクトリをインストールルートとみなす。
 * インストールルートは原本では `<repo>/.opencode`、配布先では `<home>/.harness` であり、
 * 返される PROJECT_ROOT とは `.opencode` の1階層分だけ異なる。
 * @param startDir 探索開始ディレクトリ（通常は constants.ts のディレクトリ）
 * @param statSync ファイル状態取得関数（テスト注入可）
 * @param ops パス操作（既定は current OS 実装、テストで Windows 実装を注入可能）
 * @returns インストールルート。見つからない場合は null
 */
function findInstallRootByAnchor(
  startDir: string,
  statSync: (path: string) => { isFile?: boolean },
  ops: PathOps,
): string | null {
  let current = ops.resolve(startDir);
  while (true) {
    try {
      if (statSync(ops.join(current, ...MODULE_RELATIVE_SEGMENTS)).isFile) {
        return current;
      }
    } catch (e) {
      // 権限エラー等は誤解決を避けるため探索を打ち切る（NotFound のみ親へ遡る）
      if (!(e instanceof Deno.errors.NotFound)) {
        return null;
      }
    }
    const parent = ops.dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
}

/**
 * ワークスペースのプロジェクトルートを決定的に特定する（CWD 非依存）。
 *
 * 解決順:
 * 1. 環境変数 `HARNESS_WORKSPACE_ROOT`（明示指定・最優先）
 * 2. モジュール位置アンカー（`core/shared/types/constants.ts` を含むディレクトリ）
 *    - 原本レイアウト `<repo>/.opencode/core/shared/types` → `<repo>/.opencode` を検出し `<repo>`
 *    - 配布レイアウト `<home>/.harness/core/shared/types` → `<home>/.harness`
 * 3. アンカー不在時はモジュール位置から `MODULE_RELATIVE_SEGMENTS` の深さ分だけ遡る
 *
 * カレントディレクトリは参照しない（実行場所によって解決結果が変わらない）。
 */
export function findProjectRoot(
  options: {
    envGetter: (key: string) => string | undefined;
    statSync: (path: string) => { isFile?: boolean };
    importMetaUrl: string;
    pathOps?: PathOps;
  } = {
    envGetter: (key: string) => Deno.env.get(key),
    statSync: (path: string) => Deno.statSync(path),
    importMetaUrl: import.meta.url,
  },
): string {
  const ops = options.pathOps ?? DEFAULT_PATH_OPS;

  // 1. 環境変数 HARNESS_WORKSPACE_ROOT から優先取得
  const envRoot = options.envGetter("HARNESS_WORKSPACE_ROOT");
  if (envRoot) {
    return envRoot;
  }

  // 2. モジュール位置アンカーからインストールルートを特定（CWD 非依存）
  const moduleDir = ops.dirname(ops.fromFileUrl(options.importMetaUrl));
  const installRoot = findInstallRootByAnchor(moduleDir, options.statSync, ops);
  if (installRoot) {
    // 原本は <repo>/.opencode、配布先は <dest> 直下に core/ が存在する
    return ops.basename(installRoot) === LOCAL_INSTALL_DIR_NAME
      ? ops.dirname(installRoot)
      : installRoot;
  }

  // 3. フォールバック: モジュール位置から相対セグメントの深さ分だけ遡る（決定的・CWD 非依存）
  const parents = MODULE_RELATIVE_SEGMENTS.map(() => "..");
  return ops.join(moduleDir, ...parents);
}

export const PROJECT_ROOT = findProjectRoot();

/**
 * プロジェクト全体のパス定数
 */
export const PATHS = {
  SKILLS_ROOT: ".opencode/skills/bundles",
  BUNDLES: {
    ONBOARDING: "workspace-bundle",
    GIT: "git-bundle",
    META: "meta-bundle",
    DEVELOPMENT: "development-bundle",
    MANAGEMENT: "management-bundle",
  },
  SCRIPTS: "scripts",
} as const;

/**
 * PATHS.BUNDLES の値（パス文字列）を表す型エイリアス
 */
export type BundlePathValue = typeof PATHS.BUNDLES[keyof typeof PATHS.BUNDLES];

/**
 * スキルのディレクトリパスを取得するヘルパー
 */
export function getSkillDirPath(
  bundle: BundlePathValue,
  skillName: string,
): string {
  return join(PROJECT_ROOT, PATHS.SKILLS_ROOT, bundle, skillName);
}

/**
 * スキル内のスクリプトの絶対パスを取得するヘルパー
 */
export function getSkillScriptPath(
  bundle: BundlePathValue,
  skillName: string,
  scriptName: string,
): string {
  return join(getSkillDirPath(bundle, skillName), PATHS.SCRIPTS, scriptName);
}

/**
 * スキル内のアセットパスを取得するヘルパー
 */
export function getSkillAssetPath(
  bundle: BundlePathValue,
  skillName: string,
  assetName?: string,
): string {
  const base = join(getSkillDirPath(bundle, skillName), "assets");
  return assetName ? join(base, assetName) : base;
}
