import { dirname, join } from "@std/path";
import { logger } from "../io/logger.ts";
import { errorUtil } from "../types/error.ts";

/**
 * 読了ログ（`.session/.read-log.json`）の生成・判定・置場解決を担うモジュール。
 *
 * phase-gate 本体から分離し、I/O とゲート判定の関心を一箇所に閉じ込める。
 */

export type ReadLog = Record<string, string[]>;

/**
 * 読了ログと照合し、未読ファイルの絶対パス一覧を返す。
 * @param files 参照ファイルの絶対パス一覧
 * @param readLog 読了ログ
 * @param skillKey スキルキー（解決済みディレクトリ名）
 * @returns 未読ファイルの絶対パス一覧（重複なし）
 */
export function checkReadStatus(
  files: string[],
  readLog: ReadLog,
  skillKey: string,
): string[] {
  const readFiles = readLog[skillKey] ?? [];
  const readSet = new Set(readFiles);

  return [...new Set(files)].filter((f) => !readSet.has(f));
}

/**
 * ゲート判定の結果。
 * - `pass`: 全ファイル読了。exit 0。
 * - `warn`: 未読があるが `--allow-unrecorded` により通過。exit 0（代替記録が必須）。
 * - `fail`: 未読があり既定の fail-closed。exit 1。
 */
export type GateDecision = "pass" | "warn" | "fail";

/**
 * 読了ログへファイルを記録する（純粋関数）。
 * 既存エントリへマージし、重複を排除してソートする（冪等）。
 * @param readLog 既存の読了ログ
 * @param skillKey スキルキー（解決済みディレクトリ名）
 * @param files 記録するファイルの絶対パス一覧
 * @returns 更新後の読了ログ（新しいオブジェクト）
 */
export function recordReadFiles(
  readLog: ReadLog,
  skillKey: string,
  files: string[],
): ReadLog {
  const merged = new Set([...(readLog[skillKey] ?? []), ...files]);
  return {
    ...readLog,
    [skillKey]: [...merged].sort(),
  };
}

/**
 * 未読一覧とフラグからゲート判定を決定する（純粋関数）。
 * @param unreadFiles 未読ファイルの絶対パス一覧
 * @param allowUnrecorded `--allow-unrecorded` が指定されたか
 * @returns ゲート判定
 */
export function decideGate(unreadFiles: string[], allowUnrecorded: boolean): GateDecision {
  if (unreadFiles.length === 0) return "pass";
  return allowUnrecorded ? "warn" : "fail";
}

/**
 * `loadReadLog` の戻り値。破損・読取不能を「不在」と区別する。
 */
export interface LoadReadLogResult {
  /** 読み込んだログ（不在・破損時は空） */
  log: ReadLog;
  /** 破損・不正形式・読取不能だった場合 true */
  corrupt: boolean;
}

/**
 * 読了ログを読み込む。不在は空ログ（corrupt=false）、破損・不正形式・読取不能は
 * 空ログ＋corrupt=true を返し、異常終了はしない。
 * @param logPath 読了ログの絶対パス
 * @returns 読み込み結果
 */
export async function loadReadLog(logPath: string): Promise<LoadReadLogResult> {
  let content: string;
  try {
    content = await Deno.readTextFile(logPath);
  } catch (e) {
    if (e instanceof Deno.errors.NotFound) {
      return { log: {}, corrupt: false };
    }
    logger.warn(`[phase-gate] 読了ログを読み込めませんでした: ${logPath}`);
    return { log: {}, corrupt: true };
  }

  try {
    const parsed = JSON.parse(content);
    if (!isReadLog(parsed)) {
      logger.warn(`[phase-gate] 読了ログの形式が不正です。空として扱います: ${logPath}`);
      return { log: {}, corrupt: true };
    }
    return { log: parsed, corrupt: false };
  } catch {
    logger.warn(`[phase-gate] 読了ログのJSONが破損しています。空として扱います: ${logPath}`);
    return { log: {}, corrupt: true };
  }
}

/**
 * 値が読了ログの形式（`Record<string, string[]>`）かを判定する。
 * @param value 判定対象
 * @returns 形式を満たす場合 true
 */
function isReadLog(value: unknown): value is ReadLog {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  return Object.values(value).every((entry) =>
    Array.isArray(entry) && entry.every((item) => typeof item === "string")
  );
}

/**
 * 読了ログを書き出す。親ディレクトリ（`.session/`）が無ければ作成する。
 * 一時ファイルへ書いてから `rename` することで、中断時に 0 バイト/部分JSONが残らないようにする。
 * @param logPath 読了ログの絶対パス
 * @param readLog 書き出す読了ログ
 * @throws ディレクトリ作成・書き込み・rename に失敗した場合
 */
export async function saveReadLog(logPath: string, readLog: ReadLog): Promise<void> {
  await Deno.mkdir(dirname(logPath), { recursive: true });
  const tmpPath = `${logPath}.tmp-${crypto.randomUUID()}`;
  try {
    await Deno.writeTextFile(tmpPath, `${JSON.stringify(readLog, null, 2)}\n`);
    await Deno.rename(tmpPath, logPath);
  } catch (e) {
    try {
      await Deno.remove(tmpPath);
    } catch {
      // 後始末の失敗は元のエラーを優先する
    }
    throw e;
  }
}

/**
 * 読了ログの解決オプション（テスト時に依存を注入する）。
 */
export interface ReadLogPathOptions {
  /** 環境変数取得関数。省略時は `Deno.env.get`。 */
  env?: (key: string) => string | undefined;
  /** git のリポジトリルート解決関数。省略時は `git rev-parse --show-toplevel`。 */
  gitTopLevel?: (cwd: string) => string | null;
  /** CWD 解決関数。省略時は `Deno.cwd`。 */
  cwd?: () => string;
}

/**
 * CWD が属する git リポジトリのルートを解決する（非git・git不在は null）。
 * @param cwd 起点ディレクトリ
 * @returns リポジトリルートの絶対パス、解決不能時は null
 */
function gitTopLevelFrom(cwd: string): string | null {
  try {
    const result = new Deno.Command("git", {
      args: ["rev-parse", "--show-toplevel"],
      cwd,
      stdout: "piped",
      stderr: "null",
    }).outputSync();
    if (!result.success) return null;
    const path = new TextDecoder().decode(result.stdout).trim();
    return path || null;
  } catch {
    return null;
  }
}

/**
 * 読了ログを置くワークスペースを解決する。
 * 優先順: `HARNESS_WORKSPACE_ROOT` → CWD の git リポジトリルート → CWD（警告付き）。
 * `.harnessrc` の所在ディレクトリは使わない（`.github/schemas/` 等のサブディレクトリを
 * ワークスペースと誤認し、セッション終了時のクリーンアップ対象から外れるため）。
 * @param options 依存注入オプション
 * @returns ワークスペースの絶対パス
 */
export function resolveWorkspaceRoot(options: ReadLogPathOptions = {}): string {
  const env = options.env ?? ((key: string) => Deno.env.get(key));
  const cwd = options.cwd ? options.cwd() : Deno.cwd();

  const explicit = env("HARNESS_WORKSPACE_ROOT");
  if (explicit) return explicit;

  const toplevel = (options.gitTopLevel ?? gitTopLevelFrom)(cwd);
  if (toplevel) return toplevel;

  logger.warn(
    `[phase-gate] ワークスペースを git から解決できませんでした。CWD を基準にします: ${cwd}`,
  );
  return cwd;
}

/**
 * 読了ログの絶対パス（`<workspace>/.session/.read-log.json`）を解決する。
 * @param options 依存注入オプション
 * @returns 読了ログの絶対パス
 */
export function resolveReadLogPath(options: ReadLogPathOptions = {}): string {
  return join(resolveWorkspaceRoot(options), ".session", ".read-log.json");
}

/**
 * 指定ロックを取得して処理を実行する（プロセス間の簡易排他）。
 * @param lockPath ロックファイルのパス
 * @param fn ロック保持中に実行する処理
 * @param timeoutMs ロック取得のタイムアウト（ミリ秒）
 * @returns 処理の戻り値
 * @throws タイムアウト、またはロックファイル操作に失敗した場合
 */
async function withLock<T>(
  lockPath: string,
  fn: () => Promise<T>,
  timeoutMs = 3000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (true) {
    let file: Deno.FsFile | null = null;
    try {
      file = await Deno.open(lockPath, { createNew: true, write: true });
    } catch (e) {
      if (!(e instanceof Deno.errors.AlreadyExists)) throw e;
      if (Date.now() > deadline) {
        throw new Error(`読了ログのロック取得に失敗しました: ${lockPath}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
      continue;
    }
    try {
      return await fn();
    } finally {
      file.close();
      try {
        await Deno.remove(lockPath);
      } catch {
        // ロック解放の失敗は無視する（次回 timeout で検知）
      }
    }
  }
}

/**
 * 読了ログを排他的に read-modify-write する。
 * 破損ログを検出した場合は `<logPath>.bak` へ退避してから新しいログを書く。
 * @param logPath 読了ログの絶対パス
 * @param skillKey スキルキー（解決済みディレクトリ名）
 * @param files 記録するファイルの絶対パス一覧
 * @returns 更新後のログと破損検出フラグ
 * @throws ロック取得・読込・書込に失敗した場合
 */
export async function recordReadLog(
  logPath: string,
  skillKey: string,
  files: string[],
): Promise<{ log: ReadLog; corrupt: boolean }> {
  await Deno.mkdir(dirname(logPath), { recursive: true });
  return await withLock(`${logPath}.lock`, async () => {
    const loaded = await loadReadLog(logPath);
    if (loaded.corrupt) {
      try {
        await Deno.rename(logPath, `${logPath}.bak`);
        logger.warn(`[phase-gate] 破損した読了ログを退避しました: ${logPath}.bak`);
      } catch (e) {
        logger.warn(
          `[phase-gate] 破損した読了ログを退避できませんでした: ${errorUtil.toError(e).message}`,
        );
      }
    }
    const next = recordReadFiles(loaded.log, skillKey, files);
    await saveReadLog(logPath, next);
    return { log: next, corrupt: loaded.corrupt };
  });
}

/**
 * スキル探索の解決オプション。
 * テスト時にルートを注入するために使用する（省略時は実行環境から解決する）。
 */
