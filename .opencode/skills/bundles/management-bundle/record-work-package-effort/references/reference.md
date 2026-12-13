# record-work-package-effort リファレンス

## 業務概要

セッション完了時に、決定の内訳（Effort）と介入（ナラティブ）を整理し、成果の記録・プロセス分析を実行する。

- **決定の内訳**: 数量の定義の正は `management.md` §4.2.1、記法の正は
  `.opencode/guides/effort-metrics-guide.md` §3。
- **介入**: セッション振り返りのナラティブとして記録する。Effort の単位には数えない。

## record_effort_and_analysis.ts — 実績 + 分析の一括記録

POとの対話で確定した実績とプロセス分析を一括で記録する。

### 入力パラメータ

| パラメータ               | 型                | 必須 | 説明                                                                    |
| ------------------------ | ----------------- | ---- | ----------------------------------------------------------------------- |
| `identifier`             | `{title,id,code}` | 必須 | WPの識別子                                                              |
| `actual`                 | `number`          | 必須 | 実際の決定数（新単位の適用開始以降。適用前は実績介入回数。0以上の整数） |
| `planningReview`         | `string`          | 必須 | 計画の進め方に関する振り返り                                            |
| `executionReview`        | `string`          | 必須 | 実行の進め方に関する振り返り                                            |
| `improvementSuggestions` | `string`          | 任意 | 次回に向けた改善提案                                                    |

### 出力

本スクリプトは `ExecutionResult` をJSONで出力する。

### 実行例

```bash
# 通常実行（実績記録＋分析記録を一括。id に node-id、code に Issue番号を指定）
echo '{
  "identifier": {"title":"Session-Lifecycle-Persistence","id":"I_kwDOR5-zI88AAAABKcLX9A","code":"612"},
  "actual": 3,
  "planningReview": "計画は適切だったが、ACの詳細度が不足していた",
  "executionReview": "実装はスムーズに進んだ。テスト駆動で品質が安定した",
  "improvementSuggestions": "計画時に類似WPのACを事前参照する"
}' | deno run -A .opencode/skills/bundles/management-bundle/record-work-package-effort/scripts/record_effort_and_analysis.ts

# dry-run（処理内容の確認のみ）
echo '{"identifier":{"title":"Test","id":"I_kwDOR5-zI88AAAABKcLX9A","code":"612"},"actual":0,"planningReview":"OK","executionReview":"OK"}' | deno run -A --dry-run .opencode/skills/bundles/management-bundle/record-work-package-effort/scripts/record_effort_and_analysis.ts
```

## 決定の内訳の記録（新単位の適用開始以降）

**記法の正は `.opencode/guides/effort-metrics-guide.md` §3.1（1行サマリ）と §3.2（決定ログ）**。
本ファイルでは様式を複写しない（改訂時の乖離を避けるため）。

- **1行サマリ**: `initial` / `resolved` / `incurred` / `discovered` / `dismissed` / `remaining` /
  `planned` / `actual` を §3.1 の書式で1行にまとめる。
- **決定ログ**: §3.2 の列構成で、決定ごとに追記する（追記専用）。
- **3点見積**: `initial`（WP選択時に凍結）/ `planned`（計画承認時に凍結）/ `actual`（完了時）。

### 初期項目の内訳

`initial` に含めた未決事項の処理結果を残す。

| 初期項目 | 発生源 | 未決事項 | 決定 | 決定者 |
| -------- | ------ | -------- | ---- | ------ |

- 決定不要と判明した項目は、決定欄に「決定不要」と記し、`dismissed` に計上する。
- 実装中に決定した項目は `resolved_impl` として完了時に追記する。

## 記録先（証跡）

決定の内訳は、セッション終了時に**WP本文**へ転記する（`.session/`
はワークフロー末尾で削除されるため）。

- **転記内容**: 1行サマリ（`planned` と内訳）と、初期項目の内訳の要点。
- **タイミング**: `record-sprint-metrics` 等の参照より前（セッション終了処理の直前まで）。
- **`actual` の追記**: 完了時に `resolved + resolved_impl` を1行サマリへ追記する。
- **参照**: 転記の完了ゲートは `session-planning/references/effort-reestimate.md` §4.4 に従う。
- **#921 への移行**: 構造化（ProjectV2 フィールド化）は #921
  で設計する。本スキルは文章記録のみを行う。

## 介入カウント範囲（ナラティブ用）

介入の**定義**（何を1回と数えるか）は `management.md` §4.3 を正とする。介入はセッション振り返りの
ナラティブで参照し、Effort
の単位には用いない。本節はその定義を繰り返さず、**カウントする期間の境界のみ**を定める。

- **開始**: セッション開始（計画立案の開始）時点。計画立案〜承認の介入も実績に含める。
- **終了**: セッション終了処理（`/session-end`）の**直前**まで。`/session-end` 中の指摘は、
  当該セッションの実績に数えない。
- **除外**: 承認ゲートの往復、仕様確認・選択肢への回答、単なる進行指示（「次へ」等）は介入に数えない
  （`SKILL.md` Step 2 の「介入に数えないもの（除外）」を適用する）。
