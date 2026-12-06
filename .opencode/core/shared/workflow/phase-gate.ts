import { join, resolve } from "@std/path";
import { parseArgs } from "@std/cli/parse-args";
import { logger } from "../io/logger.ts";
import { type BundlePathValue, PATHS, PROJECT_ROOT } from "../types/constants.ts";
import { errorUtil } from "../types/error.ts";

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
 * リンクパスを絶対パスへ解決する。
 * 相対パスはスキルディレクトリ基準、絶対パス（先頭 /）はプロジェクトルート基準で解決する。
 * アンカー（#section）が含まれる場合は除去する。
 */
export function resolveReferencePath(
  linkPath: string,
  skillDir: string,
  projectRoot: string,
): string {
  let cleanPath = linkPath;

  const hashIndex = cleanPath.indexOf("#");
  if (hashIndex >= 0) {
    cleanPath = cleanPath.substring(0, hashIndex);
  }

  if (cleanPath.startsWith("/")) {
    return join(projectRoot, cleanPath);
  }

  if (cleanPath.startsWith("./")) {
    return resolve(skillDir, cleanPath);
  }

  return resolve(skillDir, cleanPath);
}

/**
 * 読了ログと照合し、未読ファイルの絶対パス一覧を返す。
 */
export function checkReadStatus(
  files: string[],
  readLog: Record<string, string[]>,
  skillName: string,
): string[] {
  const readFiles = readLog[skillName] || [];
  const readSet = new Set(readFiles);

  return files.filter((f) => !readSet.has(f));
}

/**
 * スキル探索の解決オプション。
 * テスト時にルートを注入するために使用する（省略時は実行環境から解決する）。
 */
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
 */
export function parseCliArgs(args: string[]): { step: string } {
  const parsed = parseArgs(args, {
    string: ["step"],
    alias: { s: "step" },
  });

  if (!parsed.step) {
    throw new Error("--step オプションは必須です。使用例: phase-gate --step <skill-name>");
  }

  return { step: parsed.step };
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

  let readLog: Record<string, string[]> = {};
  try {
    const readLogContent = await Deno.readTextFile(
      join(PROJECT_ROOT, ".session", ".read-log.json"),
    );
    readLog = JSON.parse(readLogContent);
  } catch {
    readLog = {};
  }

  const unreadFiles = checkReadStatus(resolvedFiles, readLog, args.step);

  if (unreadFiles.length > 0) {
    logger.warn(
      `[phase-gate] 以下のファイルが未読です。読了後に再試行してください:`,
    );
    for (const file of unreadFiles) {
      logger.warn(`  - ${file}`);
    }
    Deno.exit(1);
  }

  Deno.exit(0);
}

if (import.meta.main) {
  main();
}
