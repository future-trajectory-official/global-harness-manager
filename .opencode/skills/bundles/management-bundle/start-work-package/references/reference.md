# start-work-package リファレンス

## 業務概要

計画承認後のWPに対して、計画後effort（`planned`）の再導出・記録とステータス着手（InProgress）遷移を行う。

- 単位の正: `.github/context/management.md` §4.2.1
- 記法・記入例の正:
  [.opencode/guides/effort-metrics-guide.md](/.opencode/guides/effort-metrics-guide.md) §2〜§3
- 適用開始: 導入スプリント（本プロジェクトは Sprint 34）以降。Sprint 33
  以前の記録は遡及再解釈しない。

## 数量（入力6・導出3）

| 数量            | 定義                                                           | 式                                                       |
| --------------- | -------------------------------------------------------------- | -------------------------------------------------------- |
| `initial`       | WP作成時（またはWP選択時）に列挙した未決事項の総量見積         | —                                                        |
| `resolved`      | 計測窓内にPOが決定した総数                                     | —                                                        |
| `incurred`      | 計測窓内にPO起点で生じた新規の決定要求                         | —                                                        |
| `discovered`    | 計測窓内にAI起点で発見された新規の未決事項                     | —                                                        |
| `dismissed`     | `initial` のうち決定不要と判明したもの（`initial` の部分集合） | —                                                        |
| `resolved_impl` | 実装中にPOが決定した数                                         | —                                                        |
| `remaining`     | 計画承認時点の未決定件数                                       | `initial − resolved + incurred + discovered − dismissed` |
| `planned`       | 計画後の総量見込み（承認時に凍結）                             | `resolved + remaining`                                   |
| `actual`        | 実際の総決定数                                                 | `resolved + resolved_impl`                               |

- **計測窓**: `initial` はWP選択時に凍結。`resolved` / `incurred` / `discovered` / `dismissed` は
  WP選択からセッション計画承認までを数える。承認後の決定は `resolved_impl` に計上する。
- `incurred`（PO起点）と `discovered`（AI起点）は排他。同一論点の再決定は1件追加し `reopened`
  を付す。
- `planned < initial` は正常（`dismissed` が `discovered + incurred` を上回った状態）。下方修正は
  初期見積の過大の是正であり、スコープ縮小ではない。
- **禁止**: `planned` を実績に合わせて書き換えること、根拠なく `dismissed` を増やすこと。

## 計画前見積 `initial` の確認（read-project-state 呼び出し）

対象WPの既存の `initial` を、`read-project-state` スキルのスクリプトを介して確認する。

### 入力JSON

`read-project-state` の入力スキーマに準拠する（詳細は
[input-schema.md](/.opencode/skills/bundles/management-bundle/read-project-state/references/input-schema.md)
を参照）。

| キー       | 型     | 値                             |
| ---------- | ------ | ------------------------------ |
| entityType | string | `"WorkPackage"`                |
| operation  | string | `"find"`                       |
| params     | object | `{ "itemId": "<着手WP番号>" }` |

### 実行例

```bash
echo '{"entityType":"WorkPackage","operation":"find","params":{"itemId":"643"}}' | deno run -A .opencode/skills/bundles/management-bundle/read-project-state/scripts/read_project_state.ts
```

### 出力の解釈

- 出力の `output.projectItems[].fields["harness-effort-summary"]` に、当該WPの
  `harness-effort-summary`（JSON文字列）が入る。
- 当該フィールドをパースし、`initial_estimate` を **`initial`（計画前見積）** として採用する。
  `initial` は凍結値であり、本スキルでは書き換えない。
- 当該フィールドが未設定（キーなし）の場合は `initial` が未設定のため、その旨をPOに確認する。
- `planned_estimate` が記録済みのWPに再実行する場合は、上書き前にPOへ確認する。

> **effort キーの形式（レイヤー別）**: 本セクションで扱う集計・出力値は snake_case
> （`initial_estimate` / `planned_estimate` / `actual`、`read-project-state` 等）、スクリプト入力・
> ドメイン層の `EffortRecord` は camelCase（`initialEstimate` / `plannedEstimate`）。
> 両者は同一概念のレイヤー別機械キーであり形式は変更しない。変換規則は `record-pbi-effort-analysis`
> （キー名変換）を参照。

## estimate_planned_effort.ts — 計画後effort見積り

WPの計画後effort見積り（`planned_estimate`）を記録する。`planned` の算出はスクリプトが行い、
ProjectV2 には `planned_estimate` のみを書き込む。

### 入力パラメータ

| パラメータ          | 型                | 必須 | 説明                                              |
| ------------------- | ----------------- | ---- | ------------------------------------------------- |
| `identifier`        | `{title,id,code}` | 必須 | WPの識別子                                        |
| `effort.initial`    | `number`          | 条件 | 計画前見積（凍結値）                              |
| `effort.resolved`   | `number`          | 条件 | 計画対話でPOが決定した件数                        |
| `effort.incurred`   | `number`          | 任意 | PO起点の新規決定要求（省略時0）                   |
| `effort.discovered` | `number`          | 任意 | AI起点で発見した未決事項（省略時0）               |
| `effort.dismissed`  | `number`          | 任意 | `initial` のうち決定不要と判明した件数（省略時0） |
| `plannedEstimate`   | `number`          | 条件 | 後方互換: `planned` を直接指定する旧形式          |

- `effort` と `plannedEstimate` は**どちらか一方が必須**。両方指定・両方未指定は `INVALID_INPUT`。
- `effort` 指定時は `initial` と `resolved` が必須。各値は0以上の**整数**（`NaN` / `Infinity` /
  小数は `INVALID_INPUT`）。`effort` が `null` やオブジェクト以外の場合も `INVALID_INPUT`。
- `dismissed > initial` または `remaining < 0` は `INVALID_INPUT`。
- 出力される Plan の `effortPlanned` が、算出された `planned` と一致する。
- **`initial` の突合（必須）**: 入力 `effort.initial` は `read-project-state` で読んだ凍結値
  `initial_estimate` と一致させる。不一致の場合は実行を中止してPOに確認する。
  `harness-effort-summary` は既存JSONへマージされるため、`initial_estimate` 自体は破壊されない。

### 再導出

```
remaining = initial − resolved + incurred + discovered − dismissed
planned   = resolved + remaining
```

### 実行例

```bash
# 推奨: 内訳を渡す（remaining / planned はスクリプトが算出）
echo '{"identifier":{"title":"...","id":"I_kwDO...","code":"942"},"effort":{"initial":2,"resolved":2,"discovered":1,"dismissed":1}}' \
  | deno run -A .opencode/skills/bundles/management-bundle/start-work-package/scripts/estimate_planned_effort.ts

# 後方互換: planned を直接指定
echo '{"identifier":{"title":"...","id":"I_kwDO...","code":"612"},"plannedEstimate":3}' \
  | deno run -A .opencode/skills/bundles/management-bundle/start-work-package/scripts/estimate_planned_effort.ts
```

### 記録先と証跡

- ProjectV2（Sprint Board `harness-effort-summary`）: `planned_estimate` のみ。
- 内訳: **下記の `details.summary` をそのままWP本文のエビデンス行へ転記**する（手計算しない）。
  記法の正は [effort-metrics-guide §3.1](/.opencode/guides/effort-metrics-guide.md)。

### 出力（`details`）

`--dry-run` と本実行の双方で、出力JSONに `details` が併記される（`runCli` の `describe` フック）。
後方互換入力では `{ plannedEstimate }`、内訳入力では次の形になる。

```json
{
  "breakdown": {
    "initial": 2,
    "resolved": 2,
    "incurred": 0,
    "discovered": 1,
    "dismissed": 1,
    "remaining": 0,
    "planned": 2
  },
  "summary": "WP #942: initial 2 − resolved 2 + incurred 0 + discovered 1 − dismissed 1 = remaining 0 → planned 2"
}
```

## start_wp.ts — WP着手

WPのステータスをInProgressに遷移する。

### 入力パラメータ

| パラメータ   | 型                | 必須 | 説明       |
| ------------ | ----------------- | ---- | ---------- |
| `identifier` | `{title,id,code}` | 必須 | WPの識別子 |

### 実行例

```bash
# id に node-id、code に Issue番号を指定
echo '{"identifier":{"title":"Session-Lifecycle-Persistence","id":"I_kwDOR5-zI88AAAABKcLX9A","code":"612"}}' | deno run -A .opencode/skills/bundles/management-bundle/start-work-package/scripts/start_wp.ts
```
