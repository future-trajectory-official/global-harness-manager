# 計画後見積の再導出（減算再見積）と根拠記録

`session-planning` Step 2 が行う計画後見積（`planned`）の再導出と、その根拠の記録様式を定める。
数量の定義の正は `.github/context/management.md` §4.2.1、読み方・記法・補助指標は
`.opencode/guides/effort-metrics-guide.md` を参照する。本ファイルは**手順**に限定し、写しは
再導出式（§2）と振り分け表のみに留める。

## 1. 入力: Decision Deficit Map（未決事項マップ）

- WP分解時（`define-work-package` Step 0）に提示された5列マップを、計画の入力として使う。
  書式・分類・ゼロ基準・**保存先とファイル名規約**の正は
  [decision-deficit-map.md](/.opencode/skills/bundles/management-bundle/define-work-package/references/decision-deficit-map.md)
  を参照する（保存名は `.local/notes/decision-deficit-map-pbi-<PBI番号>.md`）。
- マップ全文は `.local/notes/` に置く。**`.session/` は使わない**（`sprint-start` のクリーンアップで
  消え、`session-start`
  のセッション計画時に参照できないため）。マップ全文は**PBI完了時に削除**する。
- **入力が存在しない場合**: WP本文エビデンス行の要点（件数・各WPの `initial` 対応）のみを入力とし、
  全文が復元できない旨をPOに明示して確認する。無音でスキップしない。
- 計画対話では、マップの各行を次のいずれかへ振り分ける（各数量の定義の正は §4.2.1）。

| 振り分け先   | 条件                                                     |
| ------------ | -------------------------------------------------------- |
| `resolved`   | POが決定した（初期項目・発見項目を問わない）             |
| `dismissed`  | `initial` に含まれる項目が決定不要と判明（その部分集合） |
| `incurred`   | PO起点の新規の決定要求（要求の追加・変更）               |
| `discovered` | AI起点で新たに発見した未決事項                           |

- `incurred`（PO起点）と `discovered`（AI起点）は**排他**であり、同一事象を二重計上しない。
- 同一論点を再決定した場合は**新しい1件**として数え、`reopened` を付す。

## 2. 再導出式

```
remaining = initial − resolved + incurred + discovered − dismissed
planned   = resolved + remaining
actual    = resolved + resolved_impl
```

- **計測窓**: `initial` はWP選択時に凍結する。`resolved` / `incurred` / `discovered` / `dismissed`
  は**WP選択からセッション計画承認まで**を数える。承認後の決定は `resolved_impl` に計上する。
- `planned` はPO承認時点で凍結し、遡って書き換えない。

## 3. `planned < initial` の許容

- **`planned < initial` は正常**である。`dismissed` が `discovered + incurred`
  を上回った場合に生じ、 初期見積の過大を計画で是正した状態を意味する。
- 下方修正を「手抜き」「スコープ縮小」とみなさない。評価するのは**予測精度**（`planned` と `actual`
  の一致）と**事前可視化**であり、見積値の大小ではない。
- 上方修正（`planned > initial`）も同様に正常である（`discovered` / `incurred` の追加）。
- 禁止事項:
  - `planned` を実績に合わせて書き換えること
  - 根拠を示さずに `dismissed` を増やして見かけ上の下方修正をすること

## 4. 根拠記録の様式

### 4.1 1行サマリ

`implementation_plan.md` の「計画後見積（再導出）」節へ、承認時点の `planned`
と内訳を1行で記録する。

- **記法の正**: `.opencode/guides/effort-metrics-guide.md` §3.1（書式・記入例とも同節に従う）
- 記録する数量: `initial` / `resolved` / `incurred` / `discovered` / `dismissed` / `remaining` /
  `planned` / `actual`
- 計画時は承認時点の値を記録し、`actual` はセッション終了時に追記する。

### 4.2 決定ログ（追記専用）

| # | WP | 日時 | 発生源 | 未決事項 | 選択肢 | 決定 | 根拠 | 決定者 |
| - | -- | ---- | ------ | -------- | ------ | ---- | ---- | ------ |

- **列構成・記法の正**: `.opencode/guides/effort-metrics-guide.md`
  §3.2（列の追加・変更は同節に従う）
- **発生源**: 要求の曖昧さ／仕様の穴／規約・制約／外部環境
- プロセスの進行承認（「次へ」「OK」等）は記録しない。
- 同一論点の往復は1件。再決定は1件として数え、`reopened` を付す。
- ログは追記専用とし、後から書き換えない。

### 4.3 承認後の記録先

- `start-work-package` は**新単位**で `planned` を再導出し、ProjectV2 の `planned_estimate`
  に記録する（切替WP #942 で実装済み）。
- 内訳（`initial` / `resolved` / `incurred` / `discovered` / `dismissed` / `remaining` /
  `planned`）は WP本文のエビデンス行へ転記する。
- 本スキルは計画値と根拠の提示までを担い、ProjectV2 への書込みは行わない。

### 4.4 セッション終了前の転記（証跡消失防止）

セッション終了前に、以下をWP本文のエビデンス行へ転記する（`.session/`
はクリーンアップで削除される）。

- 1行サマリ（`planned` と内訳）
- マップの要点（件数と各WPの `initial` 対応）

転記漏れは証跡消失として扱う。**マップ全文自体の削除はPBI完了時**に行う（§1）。

## 5. 記入例

### 例A: 上方修正（`discovered` あり）

```
WP #123: initial 3 − resolved 2 + incurred 0 + discovered 1 − dismissed 0 = remaining 2
         → planned 4（= resolved 2 + remaining 2） → actual 3（= resolved 2 + 実装 1）
```

読み: 計画で2件を決定し、新たに1件を発見。`planned` は `initial` を上回る。

### 例B: 下方修正（`planned < initial`）

```
WP #124: initial 3 − resolved 1 + incurred 0 + discovered 0 − dismissed 2 = remaining 0
         → planned 1（= resolved 1 + remaining 0） → actual 1
```

読み: 初期見積3件のうち2件が決定不要（`dismissed`）と判明。過大見積の是正であり、異常ではない。

## 6. アンチパターン

| アンチパターン                                 | 問題                         | 正しい扱い                                      |
| ---------------------------------------------- | ---------------------------- | ----------------------------------------------- |
| `planned` を実績に合わせて書き換える           | 予測精度を測れない           | 承認時点で凍結し、差分は `actual` で示す        |
| `resolved` を数えず `planned = initial` のまま | 減算再見積の意味が失われる   | 決定ログと突合して `resolved` を計上            |
| `incurred` と `discovered` の二重計上          | `remaining` が過大になる     | 発生源（PO起点/AI起点）で排他に振り分ける       |
| マップを提示せず `initial` を積む              | 事前可視化という目的に反する | `define-work-package` Step 0 でマップを提示する |

## 7. 関連

- 数量の定義: `.github/context/management.md` §4.2.1
- 読み方・補助指標: `.opencode/guides/effort-metrics-guide.md`
- マップ書式:
  [decision-deficit-map.md](/.opencode/skills/bundles/management-bundle/define-work-package/references/decision-deficit-map.md)
- スキル手順: [SKILL.md](/.opencode/skills/bundles/management-bundle/session-planning/SKILL.md) Step
  2
