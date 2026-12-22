# record-pbi-effort-analysis リファレンス

## 業務概要

スプリント終了時に、対象PBI配下の全WPのeffort集計・見積内訳の提示・乖離分析をGitHubカスタムフィールドに記録する。
見積内訳は文章記録（WP本文）を情報源とし、ProjectV2 のスキーマは変更しない。

## record_pbi_effort_analysis.ts — PBI effort集計・乖離分析の記録

### 入力パラメータ

| パラメータ               | 型                                         | 必須  | 説明                                           |
| ------------------------ | ------------------------------------------ | ----- | ---------------------------------------------- |
| `identifier`             | `{title,id,code}`                          | 必須  | PBIの識別子（code=Issue番号）                  |
| `planningReview`         | `string`                                   | 任意  | 計画乖離レビュー（実実行で指定）               |
| `executionReview`        | `string`                                   | 任意  | 実行乖離レビュー（実実行で指定）               |
| `improvementSuggestions` | `string`                                   | 任意  | 改善提案（実実行で指定）                       |
| `effortSummary`          | `{initialEstimate,plannedEstimate,actual}` | 必須* | PBI配下のWP effort集計値。乖離分析記録時に必須 |

- `planningReview` / `executionReview` を**省略**した場合: `analyzeEffort`（集計）のみ実行する
- `planningReview` / `executionReview` を**指定**した場合: `analyzeEffort`（集計）→
  `recordAnalysis`（記録）を実行する
- **※乖離分析を記録する場合、`effortSummary` は必須**。`analyzeEffort` の実行結果
  `output.wp_effort_summary` を入力に引き継ぐ（`wp_effort_summary` が `harness-effort-summary`
  に記録されることを保証するため）
- **キー名変換**: `analyzeEffort` の出力は snake_case （`initial_estimate` / `planned_estimate` /
  `actual`）だが、`effortSummary` の入力キーは **camelCase**（`initialEstimate` / `plannedEstimate`
  / `actual`）へ変換して引き継ぐこと。 各値は **0以上の有限数**
  で全フィールド必須（部分指定・空オブジェクトはエラー）。

### 出力

`ExecutionResult` をJSONで出力する。`analyzeEffort` の実行結果に
`output.wp_effort_summary`（`initial_estimate` / `planned_estimate` / `actual` の合計）が含まれる。

## 見積内訳の提示（スキーマ非変更）

対象PBI配下の各WPの**WP本文**から、1行サマリと決定ログを読み取り、以下の表を PO へ提示する。

| WP | initial | resolved | incurred | discovered | dismissed | remaining | planned | actual | | --
| ------- | -------- | -------- | ---------- | ------- | ------ |

- **スコープ**: 対象PBI配下のWPのみ。スプリント全体の補助指標は `record-sprint-metrics` が扱う。
- **抽出元**: WP本文の「1行サマリ」と「決定ログ」。書式の正は
  `.opencode/guides/effort-metrics-guide.md` §3.1（1行サマリ）・§3.2（決定ログ）。
- **欠損時**: 記録が無い項目は `未記録` と表示する。`0` と混同しない。
  **集計層（`analyzeEffort`）は欠損キーを 0 として加算する**（未記録と0を区別しない）。
  この差は意図的であり、未記録の識別は提示層の責務とする。
- **合計**: 見積内訳の合計はAIが集計して提示する。ProjectV2 の `harness-effort-summary` は
  従来どおり `initial_estimate` / `planned_estimate` / `actual` の3キーのままとする。
- **既存値との関係**: `initial` / `planned` / `actual` は既存の ProjectV2 `harness-effort-summary`
  を正として補完する。`resolved` / `incurred` / `discovered` / `dismissed` / `remaining` のみ
  WP本文の1行サマリ・決定ログを情報源とする（未記録は0と区別）。
- **構造化の先送り**: 内訳のカスタムフィールド化は #921 で設計する（最低1スプリントの運用観察後）。
  本スキルはスキーマ非変更で、提示と分析ナラティブへの文章記録のみを行う。

### 実行例

```bash
# 集計のみ（dry-run。id に node-id、code に Issue番号を指定）
echo '{"identifier":{"title":"Sprint-End-Persistence","id":"I_kwDOR5-zI88AAAABKcLZJA","code":"614"}}' | deno run -A .opencode/skills/bundles/management-bundle/record-pbi-effort-analysis/scripts/record_pbi_effort_analysis.ts --dry-run

# 集計のみ（実実行）
echo '{"identifier":{"title":"Sprint-End-Persistence","id":"I_kwDOR5-zI88AAAABKcLZJA","code":"614"}}' | deno run -A .opencode/skills/bundles/management-bundle/record-pbi-effort-analysis/scripts/record_pbi_effort_analysis.ts

# 集計 + 乖離分析の記録（effortSummary 必須）
echo '{"identifier":{"title":"Sprint-End-Persistence","id":"I_kwDOR5-zI88AAAABKcLZJA","code":"614"},"planningReview":"初期見積を上回る計画変更があった","executionReview":"実績は計画内に収まった","improvementSuggestions":"初期見積精度の改善を試みる","effortSummary":{"initialEstimate":3,"plannedEstimate":4,"actual":5}}' | deno run -A .opencode/skills/bundles/management-bundle/record-pbi-effort-analysis/scripts/record_pbi_effort_analysis.ts
```

### 記録されるカスタムフィールド

| 入力フィールド           | GitHub カスタムフィールド名         |
| ------------------------ | ----------------------------------- |
| `effortSummary`          | `harness-effort-summary`            |
| `planningReview`         | `harness-variance-review-planning`  |
| `executionReview`        | `harness-variance-review-execution` |
| `improvementSuggestions` | `harness-improvement-suggestions`   |

## アーキテクチャ上の責務

- スクリプトは「stdin パース・UseCase呼び出し・結果表示」の3役割のみを担当する
- 集計・乖離分析・対話は SKILL.md の手順・AI側に保持する
- GitHub 操作は既存 UseCase（`analyzeEffort` / `recordAnalysis`）のみを経由する
