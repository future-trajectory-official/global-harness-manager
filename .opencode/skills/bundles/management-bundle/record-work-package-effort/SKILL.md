---
name: record-work-package-effort
description: セッション完了時に決定の内訳（Effort）を1行サマリと決定ログで記録し、介入ナラティブ・成果・プロセス分析を行う。適用単位×スプリント区分をPBI本文から確認する。
tags:
  - trigger: record-work-package-effort
  - trigger: record-wp-effort
  - trigger: record-effort
  - trigger: session-closed
  - trigger: effort-breakdown
  - trigger: decision-log
  - trigger: 決定の内訳
  - category: management
---

# record-work-package-effort

セッション完了時に、**決定の内訳（Effort）**と**介入（ナラティブ）**を整理し、成果の記録・プロセス分析を行う。

## Quick-Start

> [!IMPORTANT] 各ステップの責任者 各ステップの見出しに **責任者** を明記する。
>
> - `[責任者: AI]`: AIが自律実行する（確認不要）
> - `[責任者: PO]`: POが実行する
> - `[責任者: 共同]`: AIが案を提示し、**POの確定を経てから**次のステップへ進む
>   共同ステップでは、POの確定なしに記録・実行を行ってはならない。

### Step 1: 決定の内訳の収集 [責任者: AI]

セッション中の決定を、`management.md` §4.2.1
の数量へ振り分ける。単位は**POの意思決定が必要な未決事項の数**であり、
作業の複雑さやコード量ではない。

- **計測窓**: `initial` はWP選択時に凍結する。`resolved` / `incurred` / `discovered` / `dismissed`
  は **WP選択からセッション計画承認まで**を数える。承認後の決定は `resolved_impl` に計上する。
- **再導出式**: `remaining = initial − resolved + incurred + discovered − dismissed`、
  `actual = resolved + resolved_impl`。
- **発生源**: 要求の曖昧さ／仕様の穴／規約・制約／外部環境。
- **1論点＝1決定**: 進行承認（「次へ」「OK」等）は数えない。AIが既存仕様から一意に決められるものは
  `dismissed` とする。`dismissed` は **initial に含まれる項目の部分集合**であり、`discovered`
  の項目が 不要になった場合は `discovered` を取り消して `dismissed` に計上しない（二重減算の防止）。
  同一論点の再決定は新しい1件として数え、「再開」フラグ（`reopened`）を付す。
- **記録様式**: 1行サマリと決定ログの書式は `.opencode/guides/effort-metrics-guide.md` §3
  を正とし、記録先は [references/reference.md](references/reference.md) の「記録先（証跡）」に従う。
- **介入との区別**: 介入（意図修正・規約違反指摘・アプローチ軌道修正）はナラティブとして記録し、
  **Effort の単位に数えない**（`management.md` §4.3）。

> **適用開始**: 適用開始スプリントはプロジェクトの管理定義（`product.md`
> 等）またはスプリント計画で明示する。 導入前の記録は介入回数であり、遡及して再解釈しない。

### Step 2: 介入の自動収集 [責任者: AI]

セッション中のやり取りから、以下の軸で介入（ナラティブ）を整理する。

- **フェーズ**: `計画立案〜承認` / `実装`
- **種別**: `計画深度不足` / `既存資産の未読` / `プロセス逸脱` / `スコープ変動` / `意図誤認`
- **介入に数えないもの（除外）**:
  承認ゲートの往復、仕様確認・選択肢への回答、単なる進行指示（「次へ」等）は、プロセスの進行または純粋な質問応答であり介入に数えない（`management.md`
  §4.3）。見積の過大計上を防ぐため、この除外を Step 2 で明示的に適用すること。
- 各介入の事実（何が起きたか）

### Step 3: 成果の整理 [責任者: AI]

このセッションで作成・編集したファイル、テスト結果、品質検証結果を整理する。

### Step 4: 介入傾向の分析とPOとの対話 [責任者: 共同]

介入データを集計・分類し、POと共有する。この対話の中で以下を確定する。

- 決定の内訳（`resolved` / `incurred` / `discovered` / `dismissed` /
  `remaining`）。新しいゲートは増やさず、 本ステップの確認対象に含める。
- 介入のカウント方法（複数まとめて1回にカウントするか、1つを分割するかなど）
- プロセス分析の内容（計画の進め方、実行の進め方、改善提案）

**POの確定を経るまで Step 5 へ進んではならない。**

### Step 5: 実績と分析の記録 [責任者: AI]

確定した内容を一括で記録する。

```bash
echo '<JSON>' | deno run -A .opencode/skills/bundles/management-bundle/record-work-package-effort/scripts/record_effort_and_analysis.ts
```

入力パラメータは [references/reference.md](references/reference.md) を参照すること。

### Step 6: タスクファイルとWP本文の更新 [責任者: AI]

介入履歴テーブル・傾向分析・セッション成果を作業中のtask.mdに反映する。
あわせて、決定の内訳の1行サマリ（`actual` を含む）を**WP本文**へ転記する （転記の完了ゲートは
`session-planning/references/effort-reestimate.md` §4.4）。

### Step 7: 結果報告 [責任者: AI]

記録完了をPOに報告する。
