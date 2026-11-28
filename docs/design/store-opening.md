# 出店の操作（openStore）

- 状態：承認済み（2026-11-28、オーナー）
- issue：#46（親エピック #3）
- 層：主 B（関係 A、C）
- フェーズ：1（bot も同じ操作で出店する）

前提の設計：`docs/design/contracts.md`（#39）、`docs/design/equipment-and-interior.md`（#14）、`docs/design/store-location.md`（#13）、`docs/decisions/2026-11-18-store-property-and-lease.md`
関係する詳細設計：初期状態と物件（#45）、工事の進み方（#47）
architecture 8.2 の「domain の詳細設計」です。application の Command の処理（`commands/open-store.ts`）も、ここであわせて決めます。application の中身は domain の関数を呼んでエラーを置き換えるだけなので、一緒にしました。

---

## 背景
プレイヤーが地図の物件を選び、設備・内装・外装・席を決めて「出店する」を押したときの処理を決める。決まっていることは次のとおり。
- 前金と工事代を払えるだけの現金がないと出店できない。
- 前金は戻ってこず、払った週に費用にする。
- 設備は種類ごとに、買うかリースかを選べる。
- 出店の工事は3週間。

## 参考文献
- C3（初期投資と家賃の重さ）
- G1（Coffee Inc 2：場所と設備を選んで店を作る）

## 提案

### 1. 関数

```ts
// packages/domain/store/opening.ts
export interface StoreOpeningPlan {
  readonly companyId: CompanyId;
  readonly propertyId: PropertyId;
  readonly brandId: BrandId;
  readonly equipment: Readonly<Record<EquipmentTypeId, { readonly tier: Tier; readonly financing: Financing }>>;
  readonly interiorTier: Tier;
  readonly exteriorTier: Tier;
  readonly seats: number;
}

export interface OpeningCost {
  readonly upfrontFee: Yen;     // 前金（費用になる）
  readonly construction: Yen;   // 工事代：買う設備 + 内装 + 外装 + 席（資産になる）
  readonly total: Yen;          // 出店するときに要る現金
  readonly weeklyLease: Yen;    // 参考：開店してからの週のリース料
}

/** 出店にかかるお金。画面で「あといくら」を見せるためにも使う。 */
export function openingCost(plan: StoreOpeningPlan, property: Property, content: MasterData): OpeningCost;

export type StoreOpeningError =
  | { readonly kind: "notFound"; readonly id: string }
  | { readonly kind: "bankrupt" }
  | { readonly kind: "propertyUnavailable" }
  | { readonly kind: "outOfRange"; readonly field: "equipment" | "seats" }
  | { readonly kind: "insufficientCash"; readonly required: Yen; readonly available: Yen };

/** 出店を決め、工事を始める。 */
export function startStoreConstruction(
  state: GameState,
  plan: StoreOpeningPlan,
  content: MasterData,
):
  | { readonly ok: true; readonly state: GameState; readonly events: readonly GameEvent[] }
  | { readonly ok: false; readonly error: StoreOpeningError };

// packages/application/commands/open-store.ts
export function applyOpenStore(state: GameState, cmd: Extract<Command, { type: "openStore" }>, ctx: CommandContext): CommandResult;
// packages/application/commands/index.ts
export function applyCommand(state: GameState, cmd: Command, ctx: CommandContext): CommandResult; // まだ作っていない Command は notFound を返さず、型の網羅チェックで実装漏れを止める
```

### 2. チェックの順番

上から順に調べ、最初に引っかかったものを返す。

| # | 調べること | エラー |
|---|---|---|
| 1 | 会社がある | `notFound` |
| 2 | 会社が倒産していない | `bankrupt` |
| 3 | 業態（brandId）がその会社のもの | `notFound` |
| 4 | 物件がある、`available` で、期限（`expiresAt`）が今の週より後 | `notFound` / `propertyUnavailable` |
| 5 | 設備の種類が、業態の設備の種類（カフェなら2種類）とちょうど同じ。多すぎも少なすぎもだめ | `outOfRange`（`equipment`） |
| 6 | 席が1以上、物件の `maxSeats` 以下の整数 | `outOfRange`（`seats`） |
| 7 | 現金 ≥ 前金 + 工事代 | `insufficientCash` |

- 段階（1〜4）は型で守られているので、調べない。
- 店員の人数・時給・価格は、出店のときには決めない（開店の週にデフォルトで入る：#17、#16）。

### 3. お金

- **前金** ＝ 物件の `upfrontFee`。
- **工事代** ＝ 買う設備の値段の合計 + 内装の値段 + 外装の値段 + 席の数 × 1席の値段。リースにした設備は、工事代に入らない。
- 「工事代」は、設備・内装・外装・席を買うお金のことと読んでいる。これとは別の「工事の手数料」は置かない（未決事項1）。
- 出店を決めた時点で、前金 + 工事代を現金から引く。

### 4. 状態の変わり方

| 変わるもの | 中身 |
|---|---|
| 会社の `cash` | − 前金 − 工事代 |
| 新しい店 | ID は `"store-<通し番号>"`。状態は `constructing`、開店は `今の週 + constructionWeeks`（3週後）、`openedAt` は null |
| 設備 | 買うもの：資産（取得原価 ＝ 値段、減価償却の累計 0、始まる週 null）。リース：週のリース料 ＝ その段階の `weeklyLeasePayment`、始まる週 ＝ 開店の週、終わる週 ＝ 開店の週 + 104、借りなおし 0回 |
| 内装・外装 | 段階と、資産1つ（取得原価 ＝ 値段） |
| 席 | 数と、資産1つ（取得原価 ＝ 数 × 1席の値段） |
| 店のそのほか | 価格の水準は標準（100%）。店員は0人・時給0円（開店の週に入る）。士気・評判は最初の値。店長なし。損益計算書の記録は空 |
| 物件 | `occupied`（この店） |
| 起きたこと | `storeConstructionStarted` |

- リースは、開店した週から払いはじめる。工事中の費用は家賃だけ、という決定（2026-11-17）に合わせた。
- 前金を損益計算書に載せるのは、その週の計算（工事の進み方の詳細設計）で行う。

### 5. 出店の操作でしないこと
- 店員を雇う、価格を決める（開店の週に行う）。
- 店長を選ぶ（開店した週から選べる：#17）。

## 楽しさへの効き方
- 選択肢が増える快感：設備の種類ごとに「買うかリースか」を選ぶ。リースにすると、手元のお金が少なくても早く出せる。
- 数値の手応え：出店の画面で、前金・工事代・合計と「あといくら足りないか」がすぐ分かる。

## トレードオフ
- 全部買う：毎週の費用は軽いが、最初に現金が多く出ていく。
- リースにする：最初は軽いが、2年は途中でやめにくく、総額も少し高い。

## もっともらしさのチェック
- 店を出すには、物件の前金と内装・設備のお金が先に要る、は常識に沿う。
- お金が足りなければ出店できない（無理に出させない）。

## 再現しないものへの配慮
- 契約書、保証人、審査などの手続きは扱わない。

## 承認のときに決まったこと（2026-11-28、すべて提案どおり）
1. （決定：提案どおり）「工事代」を、設備・内装・外装・席を買うお金だけとしてよいか（別の工事の手数料は置かない）。
2. （決定：提案どおり）同じ週に2つの出店を決められるか。案：お金が足りれば決められる（1週間の操作の回数に制限はない：B1）。
3. （決定：提案どおり）出店を決めたあとの取り消しはできない、でよいか。案：できない（前金は戻ってこないので）。
