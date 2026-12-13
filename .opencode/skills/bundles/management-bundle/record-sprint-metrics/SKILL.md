---
name: record-sprint-metrics
description: スプリント終了時に、実績とセッション振り返りを確認してスプリントの評価を記録する。実績確認と5指標の採点・評価は本スキル内の対話で確定し、振り返りへ永続化する。
tags:
  - trigger: record-sprint-metrics
  - trigger: record-metrics
  - trigger: sprint-metrics
  - trigger: sprint-end
  - category: management
---

# record-sprint-metrics

スプリント終了時に、スプリント内の実績（完了した作業の規模・労力・ベロシティ）と各セッションの
振り返りを確認し、実績と振り返りに基づいてスプリント全体を評価する5つの指標 （目標達成度 / 見積精度
/ 品質維持 / 協働規律 / ベロシティ）を記録します。

**責務の境界**: 本スキルはスプリント終了時点の実績とセッション振り返りに基づき、5指標の評価を
POとの対話で確定し、対象スプリントの振り返りへ**永続化（記録）**する役割を担います。

**実績とセッション振り返りの確認なしに記録することを禁止する。** 記録の前に必ず「Step 1:
実績とセッション振り返りの確認」を実施する。

## 前提条件

- 対象スプリントの振り返りが作成済みであること（`plan-retrospective` 実施済み）
- 対象スプリント内の各作業パッケージのセッション振り返り・メトリクスが記録済みであること
- ベロシティ集計値が算出済みであること
- （品質プロセスの規律として）スプリントKPTの記録（`record-sprint-kpt`）が完了していること。これはデータ依存ではなく、評価記録前にスプリント全体の振り返りを一巡させるための順序規律である。

## 手順

> [!IMPORTANT] 各ステップの責任者 各ステップの見出しに **責任者** を明記する。
>
> - `[責任者: AI]`: AIが自律実行する（確認不要）
> - `[責任者: PO]`: POが実行する
> - `[責任者: 共同]`: AIが案を提示し、**POの確定を経てから**次のステップへ進む

### Step 1: 実績とセッション振り返りの確認 [責任者: AI]

対象スプリントの実績と各セッションの振り返りを収集し、**AIがスプリント全体の評価材料**として
整理して提示する。

- 完了した作業パッケージの実績（規模・労力）
- 各セッションの振り返り（協働品質指標・KPT）
- ベロシティ（完了数・合計規模）

収集方法は
[references/reference.md](/.opencode/skills/bundles/management-bundle/record-sprint-metrics/references/reference.md)
の「実績確認フェーズ」を参照すること。

**整理フォーマット**: 数値ベースの事実（実績）と AI の評価コメントを**分離**して提示する。

```
【実績（事実）】
  • 完了した作業パッケージ数 / 合計規模 / 見積一致率: ...
  • 各セッションの振り返り指標値: ...
  • 見積精度のナラティブ材料: 見積内訳（initial / resolved / incurred / discovered / planned / actual）・決定0率・過大和・過小和
【AIの評価コメント】
  • 各指標の評価材料: ...
```

### Step 2: 評価の合意 [責任者: 共同]

Step 1 で整理した評価材料を PO に提示し、5指標のスコア（1〜5）とベロシティ値を PO と対話で確定する。
**POの確定を経るまで Step 3 へ進んではならない。**

**Estimation Accuracy（見積精度）のナラティブ必須要素**: 見積内訳（initial / resolved / incurred /
discovered / dismissed / remaining / planned / actual）、
決定0率、過大和、過小和。定義・式・文字数制限は `.opencode/guides/metrics-guide.md` §2 と
[references/reference.md](references/reference.md) を正とし、本ファイルでは複写しない。

補助指標はスコアに算入しない（監視・改善の材料として併記する）。

### Step 3: 記録内容の確認 [責任者: 共同]

以下のコマンドで、記録される内容と変更理由を確認する。PO の承認後に次へ進む。 入力JSONの組み立て方は
[references/reference.md](/.opencode/skills/bundles/management-bundle/record-sprint-metrics/references/reference.md)
を参照すること。

```bash
echo '<JSON>' | deno run -A .opencode/skills/bundles/management-bundle/record-sprint-metrics/scripts/record_sprint_metrics.ts --dry-run
```

### Step 4: スプリント評価の記録 [責任者: AI]

PO の承認後、実実行で評価を記録する。

```bash
echo '<JSON>' | deno run -A .opencode/skills/bundles/management-bundle/record-sprint-metrics/scripts/record_sprint_metrics.ts
```

### Step 5: 結果報告 [責任者: AI]

記録完了を PO に報告する。

## 詳細リファレンス

- 入力JSON形式・対象の特定方法・dry-run 出力の解釈・実行パターンは
  [references/reference.md](/.opencode/skills/bundles/management-bundle/record-sprint-metrics/references/reference.md)
  を参照
