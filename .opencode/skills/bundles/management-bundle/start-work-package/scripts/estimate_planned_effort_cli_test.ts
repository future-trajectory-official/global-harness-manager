import { assert, assertEquals } from "@std/assert";

/** リポジトリルート（テストの実行 CWD に依存させない）。 */
const REPO_ROOT = new URL("../../../../../..", import.meta.url).pathname;
/** 検証対象の CLI スクリプト。 */
const SCRIPT = new URL("./estimate_planned_effort.ts", import.meta.url).pathname;

/**
 * CLI を `--dry-run` で実行し、標準出力の JSON を返す。
 *
 * @param input stdin に流す入力JSON
 * @returns パース済みの出力JSON
 * @throws {Error} CLI が非ゼロ終了した場合（stderr を添える）
 */
async function runDryRun(input: unknown): Promise<Record<string, unknown>> {
  const command = new Deno.Command(Deno.execPath(), {
    args: ["run", "-A", SCRIPT, "--dry-run"],
    cwd: REPO_ROOT,
    stdin: "piped",
    stdout: "piped",
    stderr: "piped",
  });
  const child = command.spawn();
  const writer = child.stdin.getWriter();
  await writer.write(new TextEncoder().encode(JSON.stringify(input)));
  await writer.close();
  const { code, stdout, stderr } = await child.output();
  if (code !== 0) {
    throw new Error(`CLI exited with ${code}: ${new TextDecoder().decode(stderr)}`);
  }
  return JSON.parse(new TextDecoder().decode(stdout));
}

/**
 * ユースケース: 内訳入力で planned が再導出され、出力へ伝わること（配線の契約テスト）
 * 検証意図: Plan の effortPlanned が 2 になり、details に内訳と1行サマリが併記される
 */
Deno.test("estimate_planned_effort CLI - wiring of breakdown input", async () => {
  const output = await runDryRun({
    identifier: { title: "T", id: "node", code: "942" },
    effort: { initial: 2, resolved: 2, discovered: 1, dismissed: 1 },
  });
  const steps = output.steps as Array<{ operation: string; params: Record<string, unknown> }>;
  assertEquals(steps[1].operation, "estimatePlannedEffort");
  assertEquals(steps[1].params.effortPlanned, 2);

  const details = output.details as {
    breakdown: Record<string, number>;
    summary: string;
  };
  assertEquals(details.breakdown.remaining, 0);
  assertEquals(details.breakdown.planned, 2);
  assert(details.summary.startsWith("WP #942: initial 2"));
});

/**
 * ユースケース: 後方互換入力でも出力が壊れないこと
 * 検証意図: plannedEstimate 3 が effortPlanned 3 となり、details に plannedEstimate が併記される
 */
Deno.test("estimate_planned_effort CLI - wiring of legacy input", async () => {
  const output = await runDryRun({
    identifier: { title: "T", id: "node", code: "612" },
    plannedEstimate: 3,
  });
  const steps = output.steps as Array<{ operation: string; params: Record<string, unknown> }>;
  assertEquals(steps[1].params.effortPlanned, 3);
  assertEquals((output.details as Record<string, unknown>).plannedEstimate, 3);
});
