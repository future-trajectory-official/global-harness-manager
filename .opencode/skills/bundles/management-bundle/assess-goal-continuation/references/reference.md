# assess-goal-continuation 入力JSON形式

## 入力JSON

### 確認フェーズ（pivot省略時）

```json
{
  "scope": {
    "owner": "my-org",
    "repository": "my-repo"
  }
}
```

### 更新フェーズ（pivot入力時）

```json
{
  "scope": {
    "owner": "my-org",
    "repository": "my-repo"
  },
  "pivot": {
    "description": "ガバナンスの自動化へ進化",
    "reason": "手動確認の限界に達したため",
    "code": "42"
  }
}
```

## フィールド説明

| フィールド          | 必須     | 型     | 説明                                                                                                                   |
| ------------------- | -------- | ------ | ---------------------------------------------------------------------------------------------------------------------- |
| `scope`             | 任意     | object | リポジトリ情報（省略時は Scope 解決に委ねる。未解決時の既定値はタイトル生成に使わない）                                |
| `scope.owner`       | 条件付き | string | GitHubオーナー名（scope指定時必須）                                                                                    |
| `scope.repository`  | 条件付き | string | リポジトリ名（scope指定時必須）                                                                                        |
| `title`             | 任意     | string | ProductGoalのタイトル。**改名の意思表示**であり、明示した場合のみ Issue タイトルを更新する。省略時は既存タイトルを維持 |
| `pivot`             | 任意     | object | ピボット情報（省略時は確認フェーズ）                                                                                   |
| `pivot.description` | 条件付き | string | 新しいゴールの記述（pivot指定時必須）                                                                                  |
| `pivot.reason`      | 条件付き | string | 変更理由（pivot指定時必須）                                                                                            |
| `pivot.code`        | 条件付き | string | Issue番号（pivot指定時必須。Step 1の出力から取得）                                                                     |

## 実行例

```bash
# 確認フェーズ dry-run
echo '{}' | deno run -A .opencode/skills/bundles/management-bundle/assess-goal-continuation/scripts/assess_goal_continuation.ts --dry-run

# 確認フェーズ 本実行
echo '{}' | deno run -A .opencode/skills/bundles/management-bundle/assess-goal-continuation/scripts/assess_goal_continuation.ts

# 更新フェーズ dry-run（title 省略 = 改名しない）
echo '{"pivot":{"description":"New goal","reason":"Changed","code":"42"}}' | deno run -A .opencode/skills/bundles/management-bundle/assess-goal-continuation/scripts/assess_goal_continuation.ts --dry-run

# 更新フェーズ 本実行（title 省略 = 改名しない）
echo '{"pivot":{"description":"New goal","reason":"Changed","code":"42"}}' | deno run -A .opencode/skills/bundles/management-bundle/assess-goal-continuation/scripts/assess_goal_continuation.ts

# 改名も行う場合のみ title を明示する
echo '{"title":"New Product Goal","pivot":{"description":"New goal","reason":"Changed","code":"42"}}' | deno run -A .opencode/skills/bundles/management-bundle/assess-goal-continuation/scripts/assess_goal_continuation.ts --dry-run
```

## スクリプトの動作フロー

### 確認フェーズ（pivot省略時）

1. 入力JSONを標準入力から読み取り、バリデーションを実行
2. `--dry-run`時: search + view のPlanをJSON出力
3. 本実行時: search → view でProductGoalを取得し、内容・`code`（Issue番号）・`nextVersion` を出力
   - `nextVersion` は既存コメントの `# Version: N`
     最大値+1（コメント無しは2）。**実行時に再確定される提示値**

### 更新フェーズ（pivot入力時）

1. 入力JSONを標準入力から読み取り、バリデーションを実行
2. `--dry-run`時: pivot Plan（Scope解決 + update + comment の3 Step）をJSON出力
   - `title` 省略時は update ステップに `title` を含めない（改名しない）。明示時のみ含める
   - 次バージョンは**実行時確定**のため `"nextVersion": "<next-version>"` とプレースホルダで表示する
   - dry-run は gh/git を呼ばない（不変条件）。入力検証（説明・理由の必須チェック、title
     の型）は本実行と同じものを通す
   - `title` は前後の空白を除去して改名に用いる（空文字・空白のみは省略扱い）
3. 本実行時: view でnode-id・本文・既存コメントを取得 →
   次バージョン（履歴表とコメントの最大値+1）を算出 → pivotを実行
   - 2つの情報源の大きい方を使うのは、update成功/comment失敗などの部分失敗時に同一バージョンの重複・欠番を防ぐため
   - 出力は `{"nextVersion": <実際に採番した値>, "result": <ExecutionResult>}`
   - view 失敗や既存コメント取得失敗時は、同一バージョン重複を防ぐため
     **エラー終了**する（無言で2にフォールバックしない）
