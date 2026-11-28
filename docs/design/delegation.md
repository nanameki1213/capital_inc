# 任せる（店長による店員の人数と価格の調整）

- 状態：承認済み（2026-11-28、オーナー）
- issue：#64（親エピック #3）
- 層：主 A（関係 B）
- フェーズ：1（権限移譲の形は all で使う）

前提の設計：`docs/design/staff-and-manager.md`（#17）、`docs/design/contracts.md`（#39 の 3.7）、`docs/decisions/2026-11-21-phase1-open-items.md`（D8）
関係する詳細設計：店の調整の操作（#61）、士気の動き（#62）、店長（#63）
architecture 8.2 の「domain の詳細設計」です。

---

## 背景
店長に「店員の人数」と「価格」を任せられるようにする（D8）。任せた項目は、店長が毎週自動で調整する。プレイヤーが手で変えると、その項目は任せるのが外れる。権限移譲（#4）の最初の形になる。

## 参考文献
- G1（Coffee Inc 2：店長が日々の運営を引き受ける）

## 提案

### 1. 関数

```ts
// packages/domain/staff/delegation.ts（任せる切り替えの操作）
export type DelegationError =
  | { readonly kind: "notFound"; readonly id: string }
  | { readonly kind: "storeNotOpen" }
  | { readonly kind: "noManager" };

/** 店の1つの項目を、任せる / 任せない に切り替える。 */
export function setDelegation(state: GameState, storeId: StoreId, duty: DelegatedDuty, delegated: boolean): DelegationResult;

// packages/domain/store/delegates.ts（任された店長の判断）
/** 任された店長の、その週の判断（人数と価格）。変えないときは undefined。 */
export function delegateDecisions(store: Store, duties: readonly DelegatedDuty[], week: Week, content: MasterData): { readonly staffCount?: number; readonly priceLevel?: number };

/** 任された店ごとに、店長が人数と価格を調整する。storeOperationSystem の最後（物件の入れ替わりの前）で呼ぶ。 */
export function runDelegates(state: GameState, ctx: TickContext): SystemOutput;

// packages/application/commands/delegation.ts
export function applySetDelegation(...): CommandResult;
```

- **店長の判断は store に置く。** 店長が実際に変えるときは、#61 の `setStaffCount` / `setPriceLevel`（store にある）を `by: "delegate"` で呼び、同じチェックと同じ士気の変化（人数を減らすと下がる）を通す。機能フォルダどうしは import できないので、同じ store の中に置く。
- そのため、店長の判断は1ティックの3番目（売上と費用）の最後に行う。その週の店舗損益計算書がそろったあとなので、その週の結果を見て決められる。
- 任せる切り替えの操作は、店長と `Delegation` を扱うので staff に置く。

### 2. 任せる切り替え

- 店に店長がいないと任せられない（`noManager`）。店が開店していないと切り替えられない（`storeNotOpen`）。
- 任せると：その店の `Delegation` がなければ作る。相手はその店の店長、範囲はその店、方針は `standard`。`duties` に項目を足す。
- 任せないと：`duties` から外す。空になったら `Delegation` を消す。
- 出来事は出さない（画面の切り替えの表示だけで足りるため）。

### 3. 店長の判断（毎週）

直近の週の店舗損益計算書だけを見て決める。店長の「見立て」なので、客の来店の式（#51）は使わない。

**店員の人数**

```
人手の見込み ＝ 人数 × 営業時間 × 1人1時間あたりにさばける客（#51 の servePerStaffHour）
```

| 条件 | 判断 |
|---|---|
| 取りこぼしが客の5%を超え、かつ 客 ＋ 取りこぼし ＞ 人手の見込み | 1人増やす |
| 客 ＜ 人手の見込み −（1人分の人手）× 1.5 | 1人減らす |
| それ以外 | 変えない |

- 2026-11-28 の直し（#75 の 4章）：増やす条件に「**客 ≥ 人手の見込み × 0.9**（人手をほぼ使い切っている）」を足した。席が詰まりのときも増やし続ける欠陥があったため。
- 人手が詰まりのときだけ増やす。席や設備が詰まりのときは増やさない（増やしても客は入らないため）。
- 減らすと士気が下がるので、余裕が1.5人分を超えたときだけ減らす。
- 店長の運営の力が高いほど、見込みが正確になる、などの差はつけない（フェーズ1は簡単にする）。

**価格**

2週に1回だけ見なおす（毎週動かすと、効き目が読めないため）。

| 条件 | 判断 |
|---|---|
| 取りこぼしが客の10%を超える | 5%上げる |
| 取りこぼしがなく、直近2週の営業利益が下がっている | 前回と逆の向きに5%動かす（前回がなければ5%下げる） |
| それ以外 | 変えない |

- 80〜130%の幅の外には動かさない。
- 前回の向きは、直近2週の客単価（売上 ÷ 客）の差から読む。客単価は価格の水準に比例するので、記録を増やさずに済む（contracts は変えない）。

### 4. 順番

1ティックの中では、次の順になる。

1. 3番目（売上と費用）の最後：任された店長の判断（この設計）
2. 4番目（店員と店長）：士気の動き（#62）、店長の育ち方と候補の入れ替わり（#63）

- 店長の判断は、次の週の計算から効く。人数を減らしたときの士気の下がりは、その場で起き、4番目の士気の動きはそのあとの値から始まる。

### 5. マスターデータに足す項目

```ts
interface DelegateRulesDef {
  readonly addStaffLostRate: number;     // 0.05
  readonly removeStaffSlack: number;     // 1.5（人分）
  readonly priceReviewEveryWeeks: number; // 2
  readonly raisePriceLostRate: number;   // 0.1
}
```

`MasterData` に `delegate: DelegateRulesDef` を足す。

## 楽しさへの効き方
- 選択肢が増える快感：自分で細かく触るか、店長に任せるかを、項目ごとに選べる。
- 任せると、次の店に目を向ける余裕ができる（2店舗目への準備：#21）。

## トレードオフ
- 任せる：手間がなくなるが、店長の判断は単純で、一番もうかる値を探しきれないこともある。
- 自分で触る：細かく合わせられるが、毎週の手間がかかる。

## もっともらしさのチェック
- 店長は、人手が足りなければ人を増やし、余っていれば減らす。客があふれていれば値上げする。どれも、店長がふつうにする判断に沿う。

## 再現しないものへの配慮
- 店長がプレイヤーにさからう、勝手に大きな投資をする、などは入れない。任されたことだけをする。

## 承認のときに決まったこと（2026-11-28、すべて提案どおり）
1. （決定：提案どおり）店長の判断を、1ティックの3番目（売上と費用）の最後に行う案でよいか（1章、4章）。計算の順番（architecture 5.2）は変えず、3番目の中に入れる。
2. （決定：提案どおり）店長の判断に、店長の能力の差をつけないでよいか（3章）。
