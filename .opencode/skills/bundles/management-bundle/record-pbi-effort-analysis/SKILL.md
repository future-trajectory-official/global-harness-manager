---
name: record-pbi-effort-analysis
description: スプリント終了時にPBI配下の全WPのeffort（initial/planned/actual）と見積内訳（resolved/incurred/discovered/dismissed/remaining）を集計し、effort乖離分析をPBIに記録する。既存のProjectV2 effort値とWP本文の内訳を分け、未記録を0と区別する。
tags:
  - trigger: record-pbi-effort-analysis
  - trigger: record-pbi-analysis
  - trigger: effort-variance
  - trigger: estimate-analysis
  - trigger: sprint-end
  - trigger: 見積内訳
  - trigger: effort-breakdown
  - trigger: 未記録
  - category: management
---

# record-pbi-effort-analysis

スプリント終了時、対象PBI配下の全WPのeffort（initial / planned / actual）と**見積内訳**を集計し、
AIが乖離分析（planning / execution / improvement）を実施して対象PBIに記録します。

## 前提条件

- 対象PBIがプロダクトバックログに存在していること
- PBI配下のWPのeffort情報（initial / planned / actual）が記録されていること
- 見積内訳を提示する場合、各WP本文に1行サマリ・決定ログが記録されていること （書式の正は
  `.opencode/guides/effort-metrics-guide.md` §3）

## Quick-Start

> `<JSON>` の `identifier` には次の3キーを必ず指定する。
>
> - `title`（空文字不可）
> - `id`（Issue の node ID）
> - `code`（Issue 番号）
>
> `title` を省略・空文字にすると `INVALID_INPUT` で失敗する。

```bash
# dry-run: 集計Planを確認
echo '<JSON>' | deno run -A .opencode/skills/bundles/management-bundle/record-pbi-effort-analysis/scripts/record_pbi_effort_analysis.ts --dry-run

# 実実行: 集計＋乖離分析の記録
echo '<JSON>' | deno run -A .opencode/skills/bundles/management-bundle/record-pbi-effort-analysis/scripts/record_pbi_effort_analysis.ts
```

## 手順

### 1. WP effort集計

- 対象PBI配下の全WPの initial / planned / actual を集計する。

### 2. 見積内訳の収集と提示（スキーマ非変更）

- 対象は**PBI配下のWP**。各WPの**WP本文**から1行サマリと決定ログを読み取り、次の8項目を収集する:
  `initial` / `resolved` / `incurred` / `discovered` / `dismissed` / `remaining` / `planned` /
  `actual`。
- PBI単位の内訳表として **POへ提示**する。表の書式・抽出規則・欠損の扱いは
  [references/reference.md](references/reference.md) の「見積内訳の提示」に従う。
- 内訳は文章記録を情報源とし、**ProjectV2 のスキーマは変更しない**。構造化（カスタムフィールド化）は
  #921 で別途設計する（最低1スプリントの運用観察後）。
- 記録が欠けているWPは「未記録」と表示し、0 と混同しない。
- **スコープの境界**: スプリント全体の決定0率・過大和・過小和は `record-sprint-metrics`
  が全WPを対象に 算出する。本スキルはPBI配下の内訳提示に限定する。

### 3. effort乖離分析

- 集計結果と見積内訳から AI が以下を分析する:
  - **planning（計画乖離）**: 初期見積（initial）vs 計画見積（planned）の乖離要因
  - **execution（実行乖離）**: 計画見積（planned）vs 実績（actual）の乖離要因
  - **improvement（改善提案）**: 次スプリントへの具体的な改善策
- **乖離要因の分析は集計値の合計だけでなく、PBI配下の各WPに記録されたナラティブ
  （`harness-variance-review-planning` / `harness-variance-review-execution` /
  `harness-improvement-suggestions` 等）を収集・参照して行う。**
  数値の裏付けとなる具体的な要因をWP個別の記録から特定する。
- 補助指標（決定0率・過大和・過小和・事前可視化率）の定義は `.opencode/guides/metrics-guide.md` §2
  に従う。

### 4. 記録

- 集計値（`wp_effort_summary`）と分析結果（planning / execution / improvement）を対象PBIに記録する。
- 集計値は `harness-effort-summary`、分析結果は各 `harness-variance-review-*`
  フィールドに記録される。見積内訳は分析ナラティブへ文章で含める。

### 5. 対話パターン

1. AI: dry-run で集計Planを提示し、PO確認を得る
2. AI: `analyzeEffort`
   を実実行して集計値（`output.wp_effort_summary`）を取得し、見積内訳表・乖離分析ドラフトとともに提示する
3. AI: 集計値を `effortSummary` として入力に含め、`recordAnalysis` で記録し、結果をPOに報告する
   - 記録時は `effortSummary` 必須（`harness-effort-summary` への記録を保証するため）

## 詳細リファレンス

- 入力JSON形式・見積内訳の提示様式・スクリプト呼出パターンは
  [references/reference.md](references/reference.md) を参照
