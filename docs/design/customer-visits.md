# 客の来店と満足度

- 状態：承認済み（2026-11-28、オーナー）
- issue：#51（親エピック #3）
- 層：主 B（関係 A、C）
- フェーズ：1（式は all で使う）

前提の設計：`docs/design/customers-and-reputation.md`（#15）、`docs/design/store-location.md`（#13）、`docs/design/equipment-and-interior.md`（#14）、`docs/design/equipment-by-format.md`（#25）、`docs/design/menu-and-pricing.md`（#16）、`docs/design/staff-and-manager.md`（#17）、`docs/design/contracts.md`（#39）
関係する詳細設計：営業の売上と費用（#52）、評判（#53）
architecture 8.2 の「domain の詳細設計」です。式の数字はすべてマスターデータの**初期案**で、バランステストで調整します。

---

## 背景
開店している店に、1週間で何人の客が来て、何人を入れられて、どのくらい満足したかを決める。1ティックの2番目（客の来店）で計算する。決まっていることは次のとおり。
- 客数は「来たい客の数」と「店がさばける数」の小さいほう（#15）。
- 店がさばける数は、席・設備・人手の一番小さいもの。設備は一番弱い種類で決まる（#25）。
- 外装は初めての客に、内装は満足度と価格への許容に効く（#14）。
- 客層は分けない。季節の波はない。乱数のぶれは ±5%（C1〜C3）。
- 取りこぼしと満足度の内訳を見せる（C4、C5）。
- フェーズ1で計算に使う業態の特徴は、立地との相性だけ（#20）。

## 参考文献
- C0（値上げで客が減る、近くに似た店があると客を取り合う、混んでいると不満が出る）
- C2（売上 ＝ 客数 × 客単価。客数は席数と回転で上限が決まる）
- G2（近くに店を固めると食い合う）

## 提案

### 1. 関数

```ts
// packages/domain/customer/visits.ts
export interface WeeklyVisits {
  readonly demand: number;      // 来たい客の数
  readonly capacity: number;    // さばける数
  readonly customers: number;   // 実際に入れた客
  readonly lostCustomers: number;
  readonly satisfaction: StoreWeekPl["satisfaction"];
}

/** 来たい客の数（乱数のぶれと競合を入れる前）。 */
export function baseDemand(store: Store, property: Property, content: MasterData): number;
/** 近くの競合に取られたあとの割合（0〜1）。 */
export function competitionShare(store: Store, state: GameState, content: MasterData): number;
/** さばける数と、その内訳（席・設備・人手）。 */
export function capacityOf(store: Store, state: GameState, content: MasterData): { readonly total: number; readonly seats: number; readonly equipment: number; readonly staff: number };
export function satisfactionOf(store: Store, state: GameState, utilization: number, content: MasterData): StoreWeekPl["satisfaction"];

/** 開店している店ごとに、その週の客数と満足度を出し、その週の店舗損益計算書を書きはじめる。customerVisitSystem で呼ぶ。 */
export function computeVisits(state: GameState, ctx: TickContext): SystemOutput;
```

### 2. 次の system への渡し方

機能フォルダどうしは、`GameState` を通してだけやり取りする（architecture 5.1）。
- 客の来店は、開店している店の `plHistory` に、**その週の記録を1つ足す**。中身は客数・取りこぼし・満足度だけで、お金の欄は0にしておく。
- 次の「売上と費用」（#52）が、同じ週の記録のお金の欄を埋める。
- 「評判」（#53）は、同じ週の記録の満足度を読む。
- contracts は変えない。

### 3. 来たい客の数

```
来たい客の数 ＝ 人通り × 立ち寄る割合 × 立地との相性 × 価格の効き × 呼び込む力 × 競合に取られない割合 × ぶれ
```

| 項目 | 式 | 初期案 |
|---|---|---|
| 人通り | 物件の `footTraffic` | 2,500〜14,000人/週 |
| 立ち寄る割合 | `captureRate` | 0.12 |
| 立地との相性 | 業態の `locationAffinity` | 0.85〜1.2（B4） |
| 価格の効き | （実質の価格）^(−価格の弾力)。実質の価格 ＝ 価格の水準 ÷ (1 + 内装の価格への許容) | 弾力 1.5。100%で1.0、120%で0.76、80%で1.40 |
| 呼び込む力 | 初めての客の割合 × 外装の効き + 常連の割合 × 評判の効き | 初めての客 0.5、常連 0.5 |
| 外装の効き | 外装の「目を引く力」÷ 45 | 最低限 0.44、標準 1.0、上等 1.56、最上級 2.0 |
| 評判の効き | 評判 ÷ 50 | 評判20で0.4、50で1.0、80で1.6 |
| ぶれ | 1 ± `randomSpread`（店ごとに乱数を引く） | ±5%（C3） |

- 開店した直後は評判が20なので、呼び込む力は 0.5 × 1.0 + 0.5 × 0.4 ＝ 0.7（外装が標準の場合）。評判が育つと客が増える（#15 の「だんだん知られていく」）。
- 外装は初めての客にだけ、評判は常連にだけ効く。

### 4. 競合に取られない割合

同じ街の、同じ業態の、開店している店（プレイヤーの別の店も含む）が近くにあると、客が分かれる（#15、G2）。

```
競合に取られない割合 ＝ 1 ÷ (1 + 競合の強さ × Σ 近さ × (相手の魅力 ÷ 自分の魅力))
近さ ＝ max(0, 1 − 距離 ÷ 影響の範囲)     距離は地図のマスの直線距離
魅力 ＝ 価格の効き × 評判の効き
```

| 項目 | 初期案 |
|---|---|
| 影響の範囲 | 4マス |
| 競合の強さ | 0.6 |

- 隣のマス（距離1）に同じくらいの魅力の店があると、0.69（31%を取られる）。4マス離れれば影響しない。
- 相手より安いか、評判が高ければ、取られにくい。
- 計算はすべての店について、その週の始めの状態で行う。順番で結果が変わらないようにするため。

### 5. さばける数

```
さばける数 ＝ min(席, 設備, 人手)
席   ＝ 席の数 × 1席あたりの週の回転（40人）
設備 ＝ 区分ごとに「その区分を出す設備の、1週間に出せる数 ÷ 客1人あたりの数」を出し、その一番小さいもの
人手 ＝ 店員の人数 × 営業時間 × 1人1時間あたりにさばける客（4.5人）× 士気の効き × 店長の効き
士気の効き ＝ 0.8 + 0.004 × 士気          （士気0で0.8、60で1.04、100で1.2）
店長の効き ＝ 1 + 店長の運営の力 ÷ 500     （店長がいなければ1。運営の力80で1.16）
```

- 標準の段階で席24、店員3人、士気60の場合
  - 席：24 × 40 ＝ 960
  - 設備：コーヒーの機械 1,600杯 ÷ 1 ＝ 1,600、オーブン 800品 ÷ 0.5 ＝ 1,600
  - 人手：3 × 70 × 4.5 × 1.04 ＝ 983
  - さばける数は 960 で、席が詰まりになる。
- 入れた客 ＝ min(来たい客の数, さばける数) の小数点以下を切り捨てたもの。取りこぼし ＝ 来たい客の数（切り捨て）− 入れた客。

### 6. 満足度（0〜100）

| 内訳 | 式 | 初期案 |
|---|---|---|
| 料理 | 設備の段階の平均で決める | 段階1で40、2で55、3で70、4で85 |
| 接客 | 0.6 × 士気 + 0.4 × 指導の力 − 混み具合の減点 | 指導の力は店長の「接客の指導」。店長がいなければ40 |
| 値ごろ感 | 60 − 100 × (実質の価格 − 1) | 100%で60、110%で50、80%で80。0〜100に収める |
| 居心地 | 内装の「居心地」− 混み具合の減点 ÷ 2 | 最低限20、標準45、上等70、最上級90 |
| 全体 | 4つの平均 | |

- **混み具合の減点** ＝ さばける数に対する入れた客の割合が 0.9 を超えた分 × 150。満席（1.0）で15点を引く。
- 来たい客がさばける数を大きく超えると、取りこぼしが出るうえに、満足度も下がる（「混んでいると不満が出る」：C0）。

### 7. マスターデータに足す項目

`CustomerModelDef` に、上の初期案の数字を置く。contracts.md 6章の「係数の中身はそれぞれの詳細設計で決める」の範囲。

```ts
interface CustomerModelDef {
  readonly initialReputation: Score;      // 20（#45 で決定）
  readonly captureRate: number;           // 0.12
  readonly priceElasticity: number;       // 1.5
  readonly newcomerShare: number;         // 0.5（残りが常連）
  readonly exteriorReference: number;     // 45（外装の効きが1になる「目を引く力」）
  readonly reputationReference: number;   // 50（評判の効きが1になる評判）
  readonly competition: { readonly radius: number; readonly strength: number }; // 4、0.6
  readonly servePerStaffHour: number;     // 4.5
  readonly moraleCapacity: { readonly base: number; readonly perPoint: number };   // 0.8、0.004
  readonly managerCapacityPerPoint: number;  // 1/500
  readonly foodByTier: TierTable<Score>;  // 40、55、70、85
  readonly service: { readonly moraleWeight: number; readonly coachingWeight: number; readonly coachingWithoutManager: Score }; // 0.6、0.4、40
  readonly value: { readonly atStandard: Score; readonly perPriceRate: number }; // 60、100
  readonly crowding: { readonly threshold: number; readonly penaltyPerRate: number }; // 0.9、150
}
```

## 楽しさへの効き方
- 数値が伸びる快感：評判が育つにつれて、来たい客の数が週ごとに伸びる。
- 効率化の快感：取りこぼしとさばける数の内訳（席・設備・人手）から、どこが詰まりかを読んで投資する。
- 価格の手応え：値上げすると客は減り、内装が良ければ減りにくい。

## トレードオフ
- 値上げ：1人あたりの売上は増えるが、来たい客と値ごろ感が下がる。
- 外装と評判：外装は開店直後から効き、評判は育つまで時間がかかる。
- 混ませる：売上は伸びるが、満足度が下がって評判が育ちにくい。

## もっともらしさのチェック
- 人通りの多い場所ほど客が多い、値上げで客が減る、近くに似た店があると客を取られる、満席だと入れない、混んでいると不満が出る、はすべて常識に沿う。
- 1人ずつの客は計算せず、週の合計で計算する（#15）。

## 再現しないものへの配慮
- 食中毒、口コミの炎上などの出来事は入れない。満足度は店の状態だけで決まる（#15）。

## 承認のときに決まったこと（2026-11-28、すべて提案どおり）
1. （決定：提案どおり）競合を、同じ業態の店だけにしてよいか（フェーズ1は bot もカフェだけ：E7）。
2. （決定：提案どおり）店長の「人をまとめる力」は、この設計では使わない（士気の変わり方で使う案。#17 の domain の詳細設計で決める）。
3. （決定：提案どおり）満足度の「料理」に、店長の力を入れないでよいか（案：入れない。料理は設備で決まる）。
