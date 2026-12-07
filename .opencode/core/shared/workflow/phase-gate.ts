import { basename, join, resolve } from "@std/path";
import { parseArgs } from "@std/cli/parse-args";
import { logger } from "../io/logger.ts";
import { type BundlePathValue, PATHS, PROJECT_ROOT } from "../types/constants.ts";
import { errorUtil } from "../types/error.ts";
import {
  checkReadStatus,
  decideGate,
  loadReadLog,
  type ReadLog,
  recordReadLog,
  resolveReadLogPath,
} from "./read-log.ts";

/**
 * SKILL.md の内容から `[text](path)` 形式のリンクを抽出する。
 * 以下のリンクは対象外とする：
 * - URL（http://, https://）
 * - アンカーのみ（#section）
 * - 画像リンク（![alt](path)）
 */
export function extractLinksFromSkillMd(content: string): string[] {
  const links: string[] = [];
  const regex = /(?<!!)\[([^\]]+)\]\(([^)]+)\)/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(content)) !== null) {
    const path = match[2].trim();

    if (path.startsWith("http://") || path.startsWith("https://")) {
      continue;
    }

    if (path.startsWith("#")) {
      continue;
    }

    if (path.length > 0) {
      links.push(path);
    }
  }

  return links;
}

/**
 * パスがファイルとして存在するかを判定する（例外を投げない）。
 * @param path 判定対象のパス
 * @returns ファイルが存在する場合 true
 */
function existsSync(path: string): boolean {
  try {
    return Deno.statSync(path).isFile;
  } catch {
    return false;
  }
}

/**
 * リンクパスを絶対パスへ解決する。
 * 相対パスはスキルディレクトリ基準、絶対パス（先頭 /）はプロジェクトルート基準で解決する。
 * 配布先レイアウト（`PROJECT_ROOT` がハーネスルート）では `<PROJECT_ROOT>/.opencode/...` が
 * 存在しないため、`/skills/` 以降をスキルディレクトリ基準の skills ルートへ付け替える。
 * アンカー（#section）が含まれる場合は除去する。
 * @param linkPath SKILL.md から抽出したリンク
 * @param skillDir スキルディレクトリの絶対パス
 * @param projectRoot プロジェクトルートの絶対パス
 * @param exists 存在判定関数（テスト用に注入可能）
 * @returns 解決された絶対パス
 */
export function resolveReferencePath(
  linkPath: string,
  skillDir: string,
  projectRoot: string,
  exists: (path: string) => boolean = existsSync,
): string {
  let cleanPath = linkPath;

  const hashIndex = cleanPath.indexOf("#");
  if (hashIndex >= 0) {
    cleanPath = cleanPath.substring(0, hashIndex);
  }

  if (cleanPath.startsWith("/")) {
    const primary = join(projectRoot, cleanPath);
    if (exists(primary)) return primary;

    const marker = "/skills/";
    const markerIndex = cleanPath.indexOf(marker);
    if (markerIndex >= 0) {
      // skillDir = <base>/skills/bundles/<bundle>/<name> なので3階層上が skills ルート
      const skillsRoot = resolve(skillDir, "..", "..", "..");
      const rest = cleanPath.slice(markerIndex + marker.length);
      const relocated = join(skillsRoot, rest);
      if (exists(relocated)) return relocated;

      // 配布時はスキルディレクトリ名に `global-` が付くため、リンク側の名前を実体名へ差し替える
      const segments = rest.split("/");
      const nameIndex = segments[0] === "bundles" ? 2 : 0;
      if (segments.length > nameIndex) {
        segments[nameIndex] = basename(skillDir);
        const renamed = join(skillsRoot, ...segments);
        if (exists(renamed)) return renamed;
      }
    }

    return primary;
  }

  if (cleanPath.startsWith("./")) {
    return resolve(skillDir, cleanPath);
  }

  return resolve(skillDir, cleanPath);
}

/**
 * 読了ログのデータ構造。スキル名（解決済みディレクトリ名）ごとに読了ファイルの絶対パスを保持する。
 */
// 読了ログ機構は read-log.ts に分離（後方互換のため再エクスポートする）
export {
  checkReadStatus,
  decideGate,
  type GateDecision,
  loadReadLog,
  type LoadReadLogResult,
  type ReadLog,
  type ReadLogPathOptions,
  recordReadFiles,
  recordReadLog,
  resolveReadLogPath,
  resolveWorkspaceRoot,
  saveReadLog,
} from "./read-log.ts";

export interface ResolveSkillDirOptions {
  /** 探索対象リポジトリのルート。省略時は PROJECT_ROOT。 */
  projectRoot?: string;
  /**
   * グローバル層のホームディレクトリ（`.harness` を内包するユーザーホーム）。
   * 省略時は HOME → USERPROFILE の順で解決する。空文字を明示した場合はグローバル探索を行わない。
   */
  homeDir?: string;
}

/** グローバル配布時に付与される接頭辞 */
const GLOBAL_SKILL_PREFIX = "global-";

/** 探索対象の全バンドル（探索順の固定順） */
const ALL_BUNDLES: readonly BundlePathValue[] = [
  PATHS.BUNDLES.ONBOARDING,
  PATHS.BUNDLES.GIT,
  PATHS.BUNDLES.META,
  PATHS.BUNDLES.DEVELOPMENT,
  PATHS.BUNDLES.MANAGEMENT,
];

/**
 * スキル名の表記ゆれ（グローバル接頭辞）を吸収した候補名を返す。
 * ローカルは素の名前、グローバルは `global-<name>` が実体であるため両建てで探索する。
 * @param skillName 入力されたスキル名
 * @returns 優先順の候補名（入力名を先頭にする）
 */
function skillNameVariants(skillName: string): string[] {
  if (skillName.startsWith(GLOBAL_SKILL_PREFIX)) {
    return [skillName, skillName.slice(GLOBAL_SKILL_PREFIX.length)];
  }
  return [skillName, `${GLOBAL_SKILL_PREFIX}${skillName}`];
}

/**
 * スキル候補パスを組み立てる（`<base>/bundles/<bundle>/<name>` と `<base>/<name>`）。
 * @param base スキルベースディレクトリ（例: `<repo>/.opencode/skills`）
 * @param bundles 探索対象バンドル
 * @param names 候補スキル名（優先順）
 * @returns 優先順の候補パス一覧
 */
function buildSkillCandidates(
  base: string,
  bundles: readonly BundlePathValue[],
  names: readonly string[],
): string[] {
  return names.flatMap((name) => [
    ...bundles.map((bundle) => join(base, "bundles", bundle, name)),
    join(base, name),
  ]);
}

/**
 * スキルディレクトリを複合探索する。
 * SKILL.md が存在するディレクトリをスキルディレクトリとみなす。
 *
 * 探索順（first-wins・ローカル優先。各系統で `global-` 接頭辞の有無を両建て）:
 * 1. `<projectRoot>/.opencode/skills/bundles/<bundle>/<name>`
 * 2. `<projectRoot>/.opencode/skills/<name>`（リポジトリ直置きレイアウト）
 * 3. `<homeDir>/.harness/skills/bundles/<bundle>/<name>`（グローバル層）
 *
 * HOME / USERPROFILE 不在（または `homeDir` が空文字）の場合はグローバル候補をスキップし、
 * 例外を投げず null を返す。
 * @param skillName 探索するスキル名
 * @param options 探索ルートの注入オプション（テスト用）
 * @returns スキルディレクトリの絶対パス。見つからない場合は null
 */
export async function resolveSkillDir(
  skillName: string,
  options: ResolveSkillDirOptions = {},
): Promise<string | null> {
  const projectRoot = resolve(options.projectRoot ?? PROJECT_ROOT);
  const homeDir = options.homeDir ??
    (Deno.env.get("HOME") || Deno.env.get("USERPROFILE") || "");

  const names = skillNameVariants(skillName);

  const candidates: string[] = [
    ...buildSkillCandidates(join(projectRoot, ".opencode", "skills"), ALL_BUNDLES, names),
  ];
  if (homeDir) {
    candidates.push(
      ...buildSkillCandidates(join(homeDir, ".harness", "skills"), ALL_BUNDLES, names),
    );
  }

  for (const skillDir of candidates) {
    try {
      const stat = await Deno.stat(join(skillDir, "SKILL.md"));
      if (stat.isFile) {
        return skillDir;
      }
    } catch (e) {
      if (!(e instanceof Deno.errors.NotFound)) {
        logger.debug(
          `[phase-gate] スキル探索でエラー: ${skillDir}: ${errorUtil.toError(e).message}`,
        );
      }
      continue;
    }
  }

  return null;
}

/**
 * CLI 引数をパースする。
 * @param args コマンドライン引数
 * @returns パース結果（`--step` は必須）
 */
export function parseCliArgs(
  args: string[],
): { step: string; record: boolean; allowUnrecorded: boolean } {
  const parsed = parseArgs(args, {
    string: ["step"],
    boolean: ["record", "allow-unrecorded"],
    alias: { s: "step" },
  });

  if (!parsed.step) {
    throw new Error("--step オプションは必須です。使用例: phase-gate --step <skill-name>");
  }

  return {
    step: parsed.step,
    record: parsed.record === true,
    allowUnrecorded: parsed["allow-unrecorded"] === true,
  };
}

/** ゲート自体が実行不能（ログ書込不可・ロック取得失敗等）な場合の exit code */
const EXIT_GATE_UNAVAILABLE = 2;

/**
 * 未読ファイル一覧を警告出力する。
 * @param unreadFiles 未読ファイルの絶対パス一覧
 * @param readLogPath 読了ログの絶対パス
 */
function logUnreadFiles(unreadFiles: string[], readLogPath: string): void {
  if (unreadFiles.length === 0) return;
  logger.warn(`[phase-gate] 未読ファイル ${unreadFiles.length} 件（読了ログ: ${readLogPath}）`);
  for (const file of unreadFiles) {
    logger.warn(`  - ${file}`);
  }
}

async function main() {
  const args = parseCliArgs(Deno.args.slice());

  const skillDir = await resolveSkillDir(args.step);
  if (!skillDir) {
    errorUtil.fatal(`スキル "${args.step}" が見つかりませんでした。`);
    return;
  }

  const skillMdPath = join(skillDir, "SKILL.md");
  let content: string;
  try {
    content = await Deno.readTextFile(skillMdPath);
  } catch {
    errorUtil.fatal(`SKILL.md の読み込みに失敗しました: ${skillMdPath}`);
    return;
  }

  const rawLinks = extractLinksFromSkillMd(content);
  if (rawLinks.length === 0) {
    Deno.exit(0);
  }

  const resolvedFiles = rawLinks.map((link) => resolveReferencePath(link, skillDir, PROJECT_ROOT));
  // 実体のディレクトリ名をキーにすることで、`session-planning` / `global-session-planning` の
  // 別名呼び出しでも記録と検証のキーが食い違わない。
  const skillKey = basename(skillDir);
  const readLogPath = resolveReadLogPath();

  let readLog: ReadLog = {};

  if (args.record) {
    try {
      const recorded = await recordReadLog(readLogPath, skillKey, resolvedFiles);
      readLog = recorded.log;
      logger.info(`[phase-gate] 読了ログを更新しました: ${readLogPath} (${skillKey})`);
    } catch (e) {
      const message = `読了ログを書き込めませんでした: ${readLogPath}: ${
        errorUtil.toError(e).message
      }`;
      if (!args.allowUnrecorded) {
        logger.error(`[phase-gate] ${message}`);
        logger.error(
          `[phase-gate] ゲートを実行できません（exit ${EXIT_GATE_UNAVAILABLE}）。` +
            `代替記録で通過する場合は --allow-unrecorded を明示してください。`,
        );
        Deno.exit(EXIT_GATE_UNAVAILABLE);
      }
      // 記録できていないため readLog は空のまま＝未読判定は warn に倒れる
      logger.warn(`[phase-gate] ${message}`);
    }
  } else {
    const loaded = await loadReadLog(readLogPath);
    readLog = loaded.log;
  }

  const unreadFiles = checkReadStatus(resolvedFiles, readLog, skillKey);
  const decision = decideGate(unreadFiles, args.allowUnrecorded);

  switch (decision) {
    case "pass":
      Deno.exit(0);
      break;
    case "fail":
      logUnreadFiles(unreadFiles, readLogPath);
      logger.warn(
        `[phase-gate] 未読のためゲートを通過できません。読了後に --record で記録するか、` +
          `実行不能環境では --allow-unrecorded を明示して代替記録を残してください。`,
      );
      Deno.exit(1);
      break;
    case "warn":
      logUnreadFiles(unreadFiles, readLogPath);
      logger.warn(
        `[phase-gate] --allow-unrecorded により warn 通過します。` +
          `task.md に代替記録（スキル / 参照ファイル絶対パス / 実行不能理由 / 記録日時）を残してください。`,
      );
      Deno.exit(0);
      break;
    default: {
      const exhaustive: never = decision;
      errorUtil.fatal(`不明なゲート判定です: ${exhaustive}`);
    }
  }
}

if (import.meta.main) {
  main();
}
