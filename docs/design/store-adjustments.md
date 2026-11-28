# 店の調整の操作（価格・店員の人数・時給）

- 状態：承認済み（2026-11-28、オーナー）
- issue：#61（親エピック #3）
- 層：主 B（関係 C）
- フェーズ：1（bot も同じ操作を使う）

前提の設計：`docs/design/staff-and-manager.md`（#17）、`docs/design/menu-and-pricing.md`（#16）、`docs/design/contracts.md`（#39）、`docs/decisions/2026-11-21-phase1-open-items.md`（C6、D1、D8）
関係する詳細設計：士気の動き（#62）、店長（#63）、任せる（#64）
architecture 8.2 の「domain の詳細設計」です。application の Command の処理も、ここであわせて決めます。application は domain の関数を呼ぶだけです。

---

## 背景
開店している店の「つまみ」を、プレイヤーが週ごとに動かす操作を決める。決まっていることは次のとおり。
- 価格は店全体で1つ。80〜130%を5%刻み（C6）。
- 店員の人数と時給は、フェーズ1から調整できる。時給の幅は相場の80〜200%（D1）。
- 店員の人数を減らすことは解雇にあたり、店の士気が下がる（#17）。
- 操作は次の週の計算から効く（#12）。1週間の操作の回数に制限はない（B1）。
- 手で変えた項目は「任せる」が外れる（D8）。

## 参考文献
- C0（値上げで客が減る）、C2（人手が足りないと提供が遅れ、多すぎると人件費が重い）

## 提案

### 1. 関数

```ts
// packages/domain/store/adjustments.ts
export type AdjustmentError =
  | { readonly kind: "notFound"; readonly id: string }
  | { readonly kind: "bankrupt" }
  | { readonly kind: "storeNotOpen" }
  | { readonly kind: "outOfRange"; readonly field: "priceLevel" | "staffCount" | "hourlyWage" };

type AdjustmentResult =
  | { readonly ok: true; readonly state: GameState; readonly events: readonly GameEvent[] }
  | { readonly ok: false; readonly error: AdjustmentError };

export function setPriceLevel(state: GameState, storeId: StoreId, priceLevel: number, by: ChangedBy, content: MasterData): AdjustmentResult;
export function setStaffCount(state: GameState, storeId: StoreId, count: number, by: ChangedBy, content: MasterData): AdjustmentResult;
export function setHourlyWage(state: GameState, storeId: StoreId, hourlyWage: Yen, content: MasterData): AdjustmentResult;

// packages/application/commands/adjust-store.ts
export function applySetPriceLevel(...): CommandResult;   // by は "owner"
export function applySetStaffCount(...): CommandResult;
export function applySetHourlyWage(...): CommandResult;
```

- `by` は、プレイヤー（または bot の会社）が手で変えたか（`"owner"`）、任された店長が変えたか（`"delegate"`：#64）。

### 2. チェック

| 調べること | エラー |
|---|---|
| 店がある | `notFound` |
| 店の会社が倒産していない | `bankrupt` |
| 店が開店している（工事中・改装中・閉店は不可） | `storeNotOpen` |
| 価格の水準：80〜130 の、5 の倍数 | `outOfRange`（`priceLevel`） |
| 店員の人数：1以上、`maxStaffCount`（初期案12人）以下の整数 | `outOfRange`（`staffCount`） |
| 時給：業態の相場 × 0.8 〜 × 2.0 の、整数の円 | `outOfRange`（`hourlyWage`） |

- いまと同じ値への変更は、何も変えずに成功で返す（イベントも出さない）。

### 3. 状態の変わり方

| 操作 | 変わるもの | 出す出来事 |
|---|---|---|
| 価格 | 店の `priceLevel` | `priceLevelChanged`（from、to、by） |
| 店員の人数 | 店の `staff.count`。**減らしたときは、その場で士気が下がる**（4章） | `staffCountChanged`（from、to、by） |
| 時給 | 店の `staff.hourlyWage`。士気は、次の週から時給の高さに合わせて動く（#62） | `hourlyWageChanged`（from、to） |

- プレイヤーが手で変えた（`by` が `"owner"`）とき、その項目が任されていれば、`Delegation` の `duties` から外す（D8）。任されている項目がなくなったら、その `Delegation` を消す。
- 価格と人数は、次の週の客の来店（#51）と売上と費用（#52）から効く。

### 4. 人数を減らしたときの士気

```
下がる量 ＝ cutShockPerRate × (減らした人数 ÷ 減らす前の人数)
```

- 初期案は `cutShockPerRate` ＝ 40。3人から2人に減らすと、士気が約13下がる。
- 人数を増やしても、士気は上がらない。減らしてから増やしなおしても、下がった分は戻らない。
- 時給の上げ下げで、その場で士気は動かさない。時給の高さで、週ごとに士気が近づく先が変わる（#62）。こうすると、上げてすぐ下げる、をくり返しても得をしない。

### 5. マスターデータに足す項目
- `rules.maxStaffCount`：12
- `rules.morale.cutShockPerRate`：40（`MoraleRulesDef` に足す）

## 楽しさへの効き方
- 効率化の快感：価格と人数を少し動かして、次の週の店舗損益計算書で効き目を確かめる。
- 触らなくても店は回る（デフォルトのまま）。

## トレードオフ
- 人数を減らす：人件費はすぐ減るが、士気がその場で下がり、さばける数と接客が落ちる。
- 時給を上げる：人件費は重くなるが、士気が少しずつ上がる。

## もっともらしさのチェック
- 人を減らすと残った人の空気が悪くなる、給料を上げるとやる気が少しずつ上がる、は常識に沿う。

## 再現しないものへの配慮
- 解雇の演出はしない。数字と短い一言で伝える（#17）。

## 承認のときに決まったこと（2026-11-28、すべて提案どおり）
1. （決定：提案どおり）店員の人数の上限を12人にしてよいか（席や設備に対して多すぎると、さばける数は増えず人件費だけが増える：#17）。
2. （決定：提案どおり）いまと同じ値への変更を、エラーにせず成功で返してよいか。
