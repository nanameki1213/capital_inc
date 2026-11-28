# 競合 bot の動き（価格・店長・出店・撤退）

- 状態：承認済み（2026-11-28、オーナー）
- issue：#74（親エピック #3）
- 層：主 B（関係 A）
- フェーズ：1（bot はフェーズ4まで育ち続ける）

前提の設計：`docs/design/competitor-bots.md`（#19）、`docs/design/contracts.md`（#39 の 11章の6）、`docs/design/initial-state-and-listings.md`（#45）、`docs/design/store-opening.md`（#46）、`docs/design/managers.md`（#63）、`docs/design/delegation.md`（#64）
関係する詳細設計：閉店（#73）
architecture 8.2 の「domain の詳細設計」です。application の 1ティックの流れ（`simulation/`）の変更も、ここで決めます。式の数字はマスターデータの初期案です。

---

## 背景
いまの bot の店は、開店したときの状態のまま何もしない。bot に価格・人・出店・撤退の判断をさせる。決まっていることは次のとおり。
- bot はカフェの会社3社、1社あたり1〜2店で始まる。40週のあいだに、出店か撤退が1〜2回起きる程度（E6）。
- bot は性格ごとに決まったルールで動く（E8）。プレイヤーを狙い撃ちにしない（#19）。
- bot の操作も、プレイヤーと同じ Command を通す（#39 の 11章の6）。
- 1ティックの1番目が「競合 bot の行動」（architecture 5.2）。

## 参考文献
- G1（Coffee Inc 2：競合の店と市場を取り合う）
- G2（最初の店は競合の近くを避ける、という定石）

## 提案

### 1. 全体の形：bot は「判断」だけを domain で行い、操作は Command で通す

domain は application の Command を知らない（architecture 4章）。そのため、次の形にする。

1. **domain の bot**：その週の状態から、bot の会社ごとに「したいこと」（`BotAction`）の一覧を作る。状態は変えない。
2. **application の tick**：1番目の「競合 bot の行動」で、`BotAction` を Command に置きかえ、`applyCommand` で1つずつ通す。プレイヤーと同じチェックを通るので、通らなかった操作は何もしない。
3. そのあと、2番目以降の systems（客の来店 → … → お金）を、いまの順に呼ぶ。

```ts
// packages/domain/bot/actions.ts
export type BotAction =
  | { readonly type: "openStore"; readonly companyId: CompanyId; readonly propertyId: PropertyId; readonly brandId: BrandId;
      readonly equipment: Readonly<Record<EquipmentTypeId, { readonly tier: Tier; readonly financing: Financing }>>;
      readonly interiorTier: Tier; readonly exteriorTier: Tier; readonly seats: number }
  | { readonly type: "closeStore"; readonly storeId: StoreId }
  | { readonly type: "setPriceLevel"; readonly storeId: StoreId; readonly priceLevel: number }
  | { readonly type: "appointManager"; readonly storeId: StoreId; readonly candidateId: ManagerId }
  | { readonly type: "setDelegation"; readonly storeId: StoreId; readonly duty: DelegatedDuty; readonly delegated: boolean };

// packages/domain/bot/plan.ts
/** bot の会社ごとの、その週の判断。乱数は ctx.rng から引く。 */
export function planBotActions(state: GameState, ctx: TickContext): readonly BotAction[];

// packages/application/simulation/bots.ts
/** BotAction を Command にして通す。通らなかったものは捨てる。 */
export function runBots(state: GameState, ctx: SimulationContext): Result;
```

- `BotAction` は、Command の一部と同じ形にする。application での置きかえは、そのまま写すだけにする。
- `TICK_SYSTEMS` から `botSystem` を外し、`tick` の最初に `runBots` を呼ぶ。計算の順番（architecture 5.2 の6つ）は変わらない。1番目の中身が、system から「Command を通すこと」に変わるだけ（未決事項1）。
- 乱数は、いまと同じく `deriveRng(シード, 週, "bot")` で作る。

### 2. 店員の人数は、店長に任せる

bot は、店長を雇って、店員の人数を任せる（#64 の仕組みをそのまま使う）。人数の判断を bot に別に持たせないため。

- 開店している店に店長がいなければ、会社の候補から1人選ぶ（`appointManager`）。
- 選んだら、店員の人数を任せる（`setDelegation`）。価格は任せない（bot の性格で決める：3章）。
- 候補の選び方は性格で変える：安売り型は希望の給料が一番安い人、高級型は能力の平均が一番高い人、出店を急ぐ型は「能力の平均 ÷ 希望の給料」が一番高い人。

### 3. 価格

開店から `priceReviewEveryWeeks`（4）週ごとに見なおす。

| 条件 | 判断 |
|---|---|
| 取りこぼしが客の10%を超える | 5%上げる |
| 客が4週前より10%以上減った | 5%下げる（競合への値下げで応じる：#19） |
| それ以外 | 変えない |

- 動かせる幅は、性格ごとに決める。

| 性格 | 最初の価格 | 動かせる幅 |
|---|---|---|
| 安売り型 | 90% | 80〜95% |
| 高級型 | 115% | 105〜130% |
| 出店を急ぐ型 | 100% | 90〜110% |

### 4. 出店

毎週、会社ごとに1回だけ考える。次の全部を満たしたら、1店だけ出す。

1. 会社の開店している店と工事中の店の数が、`maxStores`（3）より少ない。
2. 最後に出店してから `minWeeksBetweenOpenings`（20週）たった。最初の店は、週0に開店したものとして数える。
3. 現金 ≥ 出店にかかるお金 × `cashMultiplier`。

- 出店にかかるお金は、#46 の `openingCost`。段階は性格の `initialTier`、設備はすべて買う、席は物件の広さいっぱい。
- `cashMultiplier`：出店を急ぐ型は1.2、ほかは1.8（開店してから黒字になるまでの赤字に耐える分）。

**物件の選び方**（地図に並ぶ物件から、点数が一番高いもの）

```
点数 ＝ 好み × 競合の少なさ
好み：  立地重視（高級型）     ＝ 人通り × 立地との相性
        割安重視（ほかの2つ） ＝ 人通り × 立地との相性 ÷ 週の家賃
競合の少なさ ＝ 1 ÷ (1 ＋ Σ 近さ)     近さは #51 と同じ（4マス以内の、同じ業態の開店している店・工事中の店）
```

- プレイヤーの店も、bot の店も、同じ「近さ」で数える。プレイヤーを狙うことはない（近くに店があるほど避ける）。
- 点数が同じなら、物件の ID の小さいほう。乱数は使わない。

### 5. 撤退

毎週、開店している店ごとに考える。次のどちらかを満たしたら、閉める（#73 の `closeStore`）。

1. 開店から `minWeeksOpen`（20週）以上たち、直近 `lossWeeks`（8週）の純利益がすべてマイナス。
2. 会社の現金がマイナス。このときは、直近8週の純利益の合計が一番小さい店を1つだけ閉める（倒産の手前の立て直し：E13）。

- 1つの会社が、同じ週に出店と撤退の両方はしない（撤退を先に考える）。

### 6. マスターデータに足す項目

`BotPersonalityDef` に足す。

```ts
interface BotPersonalityDef {
  readonly name: string; readonly initialTier: Tier; readonly priceLevel: number; readonly initialReputation: Score; // 決定済み（#45）
  readonly priceRange: Range;                  // 80〜95 / 105〜130 / 90〜110
  readonly priceReviewEveryWeeks: number;      // 4
  readonly managerPreference: "cheapest" | "best" | "value";
  readonly sitePreference: "traffic" | "value";
  readonly expansion: { readonly maxStores: number; readonly minWeeksBetweenOpenings: number; readonly cashMultiplier: number }; // 3、20、1.2 / 1.8
  readonly closing: { readonly minWeeksOpen: number; readonly lossWeeks: number }; // 20、8
}
```

## 楽しさへの効き方
- 効率化の快感：競合が値下げしたら、値下げで応じるか、内装と評判で勝つかを考える。
- 数値が伸びる快感：競合が撤退すると、客が流れてきて伸びる。
- 出店は3週間の工事中として見えるので、突然ではない（#19）。

## トレードオフ
- 決まったルールなので、読めば次の動きがわかる。代わりに、意外な動きは少ない。
- bot が店長に人数を任せるので、bot の人件費の動きは、プレイヤーが店長に任せたときと同じになる。

## もっともらしさのチェック
- もうかっている会社は店を増やす、赤字が続いた店は閉まる、客が減ったら値下げする、競合の近くは避ける、は常識に沿う。
- bot はプレイヤーと同じ Command を通るので、「bot だけずるい」動きにならない（#19）。

## 再現しないものへの配慮
- bot がプレイヤーを狙って近くに出店する、安売りで潰しにくる、などの動きは入れない（#19、`docs/game-design.md` 5.3）。

## 承認のときに決まったこと（2026-11-28、すべて提案どおり）
1. （決定：提案どおり）**1ティックの1番目を、system ではなく「bot の Command を通すこと」にしてよいか（1章）。** 計算の順番そのもの（architecture 5.2 の6つ）は変えない。architecture 5.2 には「systems を呼ぶ順番」とあるので、書き足しが要るなら、その提案を別に出す。
2. （決定：提案どおり）bot の店員の人数を、店長に任せる形（2章）でよいか。
3. （決定：提案どおり）出店と撤退の回数は、バランスの確認で見る。40週で1〜2回（E6）にならなければ、`cashMultiplier` と `lossWeeks` を直す。
