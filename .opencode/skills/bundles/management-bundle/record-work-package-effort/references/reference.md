# record-work-package-effort リファレンス

## 業務概要

セッション完了時に、介入の整理・成果の記録・プロセス分析を実行する。

## record_effort_and_analysis.ts — 実績 + 分析の一括記録

POとの対話で確定した介入実績とプロセス分析を一括で記録する。

### 入力パラメータ

| パラメータ               | 型                | 必須 | 説明                         |
| ------------------------ | ----------------- | ---- | ---------------------------- |
| `identifier`             | `{title,id,code}` | 必須 | WPの識別子                   |
| `actual`                 | `number`          | 必須 | 実績介入回数（0以上の整数）  |
| `planningReview`         | `string`          | 必須 | 計画の進め方に関する振り返り |
| `executionReview`        | `string`          | 必須 | 実行の進め方に関する振り返り |
| `improvementSuggestions` | `string`          | 任意 | 次回に向けた改善提案         |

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

## 介入カウント範囲

介入の**定義**（何を1回と数えるか）は `management.md` 4.3 を正とする。本節はその定義を繰り返さず、
**カウントする期間の境界のみ**を定める。

- **開始**: セッション開始（計画立案の開始）時点。計画立案〜承認の介入も実績に含める。
- **終了**: セッション終了処理（`/session-end`）の**直前**まで。`/session-end` 中の指摘は、
  当該セッションの実績に数えない。
- **除外**: 承認ゲートの往復、仕様確認・選択肢への回答、単なる進行指示（「次へ」等）は介入に数えない
  （`SKILL.md` Step 1 の「介入に数えないもの（除外）」を適用する）。
