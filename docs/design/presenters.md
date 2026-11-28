# 表示用データ（presenters）

- 状態：承認済み（2026-11-28、オーナー）
- issue：#78（親エピック #3）
- 層：主 C（関係 A、B）
- フェーズ：1（形は all で使う）

前提の設計：`docs/architecture.md` 5.3、`docs/design/week-progression.md`（#12）、`docs/design/store-pl.md`（#18）、`docs/design/customer-visits.md`（#51）、`docs/design/menu-and-pricing.md`（#16 の C9）、`docs/design/store-opening.md`（#46）、`docs/design/managers.md`（#63）、`docs/design/delegation.md`（#64）、`docs/design/bankruptcy.md`（#76）、`docs/decisions/2026-11-21-phase1-open-items.md`（C4、C5、C9、E1〜E5）
オーナーの指示（2026-11-28）：**地図はアイソメトリックな3Dで、カジュアルに。**
architecture 8.2 の「adapters の詳細設計」です。画面（app）の設計は、このあと別に出します。

---

## 背景
画面は、ゲームの状態（GameState）を直接読まず、adapters の presenters が作る表示用データ（ViewModel）だけを使う（architecture 4章、5.3）。フェーズ1の画面に要る表示用データを決める。
- presenters は、GameState を読んで ViewModel を返すだけの関数。状態を変えない（architecture 5.3）。
- お金の表示（3桁区切り、万・億）は presenters で行う（architecture 5.3）。
- ゲーム内に表示するテキストは、コードに直書きせず、まとめて管理する（coding-rules 2章）。

## 参考文献
- G1（Coffee Inc 2：損益などの報告書で経営を見せる。序盤が難しいというレビュー）
- C1、C2、C3（店舗損益計算書の目安）

## 提案

### 1. 全体の決まり

- ViewModel は、すべて**プレーンデータ**（数・文字列・真偽・配列・オブジェクト）。そのまま Web Worker から画面に渡せる形にする。
- 表示用の文字列（整形したお金、割合、ラベル）と、画面の判断に使う生の値（色づけの段階、並べ替え用の数）を、両方持つ。
- presenters は、domain の関数を呼んでよい（adapters → domain は許されている：architecture 4章）。ゲームのルールを adapters の中で計算しなおさない。たとえば、出店にかかるお金は domain の `openingCost`、さばける数の内訳は `capacityOf` を呼ぶ。
- 関数の形は `present〇〇(state: GameState, content: MasterData, ...): 〇〇View`。

### 2. 数字の整形（`presenters/format.ts`）

| 関数 | 例 | 使う場所 |
|---|---|---|
| `yenExact(n)` | `1,234,567円`、`−58,000円` | 店舗損益計算書の表の中 |
| `yenShort(n)` | `9,800円`、`58.3万円`、`1,234万円`、`1.23億円` | 見出し、地図、カード |
| `percent(r)` | `25.1%` | 割合 |
| `signedYen(n)` | `+12,000円`、`−3,500円` | 先週との差 |
| `weeks(n)` | `あと3週` | 期限 |

- 1万円未満は円で、1万円以上は「万円」（1,000万円未満は小数1桁）、1億円以上は「億円」（小数2桁）で書く。
- マイナスは全角の「−」で書く。

### 3. テキストの置き場（`presenters/texts.ts`）

- ラベル（「売上高」「店舗損益計算書」など）、立地や段階の名前以外の画面の文言、出来事のお知らせの文面を、**1つのファイル**にまとめる。
- 立地・業態・設備・段階・メニューの名前は、マスターデータの `name` を使う（すでに content にある）。
- 出来事のお知らせは、ひな形に名前と数字を差し込む（例：「{会社}が{立地}に新しい店を出します（あと{n}週で開店）」）。

### 4. 表示用データの一覧

| ViewModel | 関数 | 使う画面 |
|---|---|---|
| `HeaderView` | `presentHeader` | どの画面でも上に出る帯 |
| `WeekResultView` | `presentWeekResult` | 週の結果の画面（毎週必ず出る：#12） |
| `MapView` | `presentMap` | 街の地図（アイソメトリックな3D） |
| `OpeningPlanView` | `presentOpeningPlan` | 出店の画面 |
| `StoreDetailView` | `presentStoreDetail` | 店の詳細と調整 |
| `StorePlView` | `presentStorePl` | 店舗損益計算書 |
| `ManagersView` | `presentManagers` | 店長の候補と、雇っている店長 |
| `GameOverView` | `presentGameOver` | 倒産したとき |

### 5. 各 ViewModel の中身

**HeaderView**

```ts
interface HeaderView {
  readonly week: number;                 // 「第12週」
  readonly companyName: string;
  readonly cash: string;                 // yenShort
  readonly storeCount: number;
  readonly warning: null | { readonly kind: "grace"; readonly weeksLeft: number; readonly text: string } // 「あと2週で倒産します」
                       | { readonly kind: "bankrupt"; readonly text: string };
}
```

**WeekResultView**（全店舗の集計：#12）

```ts
interface WeekResultView {
  readonly week: number;
  readonly sales: Figure;      // 週間売上高
  readonly netProfit: Figure;  // 週間純利益
  readonly cashFlow: Figure;   // CF（入ってきた現金 − 出ていった現金）
  readonly notices: readonly Notice[]; // その週の出来事（新聞 #24 ができるまでの代わり）
}
interface Figure { readonly value: number; readonly text: string; readonly change: string | null; readonly tone: "up" | "down" | "flat" }
interface Notice { readonly kind: "own" | "rival" | "warning"; readonly text: string; readonly storeId: string | null }
```

- お知らせにするのは、その週の GameEvent のうち次のもの：自分と競合の出店・開店・撤退、競合の値下げ、店長の選任、リースの借りなおし、猶予に入った・戻った・倒産。
- 新聞（#24）が承認されたら、`notices` は新聞の記事に置きかえる。

**MapView**（アイソメトリックな3D）

presenters は、**格子の上の位置と、描く順番、見た目のヒント**だけを返す。3Dの描き方（投影、カメラ、モデル）は画面の設計で決める。

```ts
interface MapView {
  readonly width: number;   // 格子の幅（20）
  readonly height: number;  // 格子の高さ（12）
  readonly lots: readonly MapLot[]; // 描く順番（奥から手前：x ＋ y の小さい順）に並べる
}

interface MapLot {
  readonly propertyId: string;
  readonly x: number; readonly y: number;      // 格子の位置
  readonly depth: number;                       // x ＋ y（同じなら x の小さい順）
  readonly locationKind: string;                // 立地の ID（地面の色や小物の見た目に使う）
  readonly locationName: string;
  readonly kind: "listing" | "ownStore" | "rivalStore" | "constructing" | "closed";
  readonly building: {
    readonly size: "small" | "medium" | "large";  // 席の数（広さ）から：〜24 / 〜36 / それより上
    readonly style: 1 | 2 | 3 | 4;                 // 外装の段階（物件だけなら 0 にはせず、空き店舗の見た目にする）
    readonly colorKey: string;                     // 会社ごとの色の鍵（プレイヤーは "player"、bot は会社の順に "rival1"〜）
  } | null;                                        // 空き物件は null（空き地／空き店舗として描く）
  readonly label: string;                          // 店の名前、または「空き物件」
  readonly badge: null | { readonly text: string; readonly tone: "info" | "warning" }; // 「工事中 あと2週」「あと1週で消えます」「満席」
  readonly busy: "quiet" | "normal" | "busy" | null; // 混み具合（直近の週の、客 ＋ 取りこぼしに対する客の割合から）。人の数のアニメーションなどに使う
  readonly listing: null | {                       // 空き物件だけ
    readonly weeklyRent: string; readonly upfrontFee: string; readonly footTraffic: string; readonly maxSeats: number;
    readonly expiresInWeeks: number;
    readonly standardOpeningCost: string;         // 標準の段階ですべて買ったときの出店にかかるお金（openingCost）
  };
  readonly rival: null | { readonly priceLevel: string; readonly companyName: string }; // 競合の店だけ（#19：価格の水準と混み具合が見える）
}
```

- 地図の上で物件を押すと、空き物件なら `OpeningPlanView`、自分の店なら `StoreDetailView`、競合の店なら `listing`／`rival` の情報を小さく出す。
- 「カジュアル」の見た目のために、混み具合（`busy`）と工事中（`constructing`）を、人の数や足場などの動きで見せられるようにしておく。

**OpeningPlanView**（出店の画面：#46）

```ts
interface OpeningPlanView {
  readonly property: MapLot;
  readonly equipment: readonly { readonly typeId: string; readonly name: string; readonly tiers: readonly TierOption[] }[];
  readonly interior: readonly TierOption[];
  readonly exterior: readonly TierOption[];
  readonly seats: { readonly max: number; readonly pricePerSeat: string };
  readonly cash: string;
}
interface TierOption { readonly tier: 1 | 2 | 3 | 4; readonly name: string; readonly price: string; readonly weeklyLease: string | null; readonly effect: string }

/** 選んだ組み合わせのお金。選ぶたびに呼ぶ。 */
function presentOpeningCost(state, content, plan): {
  readonly upfrontFee: string; readonly construction: string; readonly total: string; readonly weeklyLease: string;
  readonly affordable: boolean; readonly shortfall: string | null; // 「あと 123.4万円 足りません」
};
```

**StoreDetailView**（店の詳細と調整：#61、#63、#64）

```ts
interface StoreDetailView {
  readonly storeId: string; readonly name: string; readonly locationName: string;
  readonly status: { readonly kind: "constructing" | "open" | "renovating" | "closed"; readonly text: string };
  readonly reputation: number;    // 整数（#53）
  readonly morale: number;        // 整数
  readonly price: { readonly level: number; readonly options: readonly number[]; readonly delegated: boolean;
                    readonly hintUp: { readonly customers: "up" | "down"; readonly perCustomer: "up" | "down" } | null; // 5%上げたときの向き（C9）
                    readonly hintDown: { ... } | null };
  readonly staff: { readonly count: number; readonly min: number; readonly max: number; readonly delegated: boolean;
                    readonly hourlyWage: string; readonly wageMin: number; readonly wageMax: number; readonly marketWage: string };
  readonly capacity: { readonly seats: number; readonly equipment: number; readonly staff: number; readonly bottleneck: "seats" | "equipment" | "staff"; readonly text: string }; // 「いまは席が詰まっています」
  readonly lastWeek: { readonly customers: number; readonly lostCustomers: number; readonly sales: string; readonly netProfit: string } | null;
  readonly investments: readonly { readonly target: string; readonly name: string; readonly tier: number; readonly financing: "purchase" | "lease" | null }[];
  readonly manager: null | { readonly name: string; readonly abilities: readonly { readonly label: string; readonly value: number }[]; readonly weeklySalary: string; readonly weeksAsManager: number };
  readonly canDelegate: boolean;   // 店長がいるときだけ
}
```

- 価格を変えたときの向き（C9）は、domain の `baseDemand` と `perCustomer` を、いまの価格と ±5% で呼び、客数と1人あたりのもうけ（客単価 − 1人の食材費）がどちらに動くかだけを返す。数字は見せない。
- さばける数の内訳は、domain の `capacityOf` を呼ぶ。

**StorePlView**（店舗損益計算書：#18、E1〜E3）

```ts
interface StorePlView {
  readonly title: string;          // 「店舗損益計算書」（E1）
  readonly period: "week" | "last4" | "sinceOpening";
  readonly sections: readonly PlSection[];  // 売上高、売上原価、売上総利益、販管費、営業利益、特別損失、純利益（E2）
  readonly kpis: { readonly customers: string; readonly averageSpend: string; readonly lostCustomers: string }; // 客数 × 客単価、取りこぼし（C4）
  readonly satisfaction: readonly { readonly label: string; readonly value: number }[]; // 料理、接客、値ごろ感、居心地（C5）
  readonly trend: readonly { readonly week: number; readonly netProfit: number }[];     // 小さな折れ線（直近12週）
}
interface PlSection { readonly label: string; readonly kind: "line" | "subtotal" | "total"; readonly rows: readonly PlRow[] }
interface PlRow {
  readonly label: string; readonly amount: string; readonly ratio: string; // 売上に対する割合
  readonly change: string | null;                                          // 先週との差（期間が「今週」のときだけ）
  readonly benchmark: null | { readonly text: string; readonly level: "ok" | "caution" | "alert" }; // 目安と比べた色（E3）。目安の数字も見せる
}
```

- 期間の切り替え（今週 / 直近4週 / 開店から）は、`plHistory` を足し合わせて作る（#18）。
- 目安（E3）：食材費・人件費・家賃の3つにつける。目安の数字はマスターデータに置く（6章）。

**ManagersView**（#63）

```ts
interface ManagersView {
  readonly candidates: readonly { readonly id: string; readonly name: string; readonly abilities: readonly { readonly label: string; readonly value: number }[]; readonly askingSalary: string; readonly expiresInWeeks: number }[];
  readonly employed: readonly { readonly id: string; readonly name: string; readonly storeName: string | null; readonly weeklySalary: string; readonly salaryMin: number; readonly salaryMax: number; readonly weeksAsManager: number }[];
}
```

**GameOverView**（#76）：倒産した週、会社の名前、最後の現金、経営した週数、出した店の数。どの判断から傾いたかの振り返り（overview 5.3 の3）は、あとの設計で足す。

### 6. マスターデータに足すもの

店舗損益計算書の目安（E3）。`MasterData` に `plBenchmarks` を足す（`content/data/pl-benchmarks.json`、#77 と同じ検証）。

| 行 | 目安（売上に対する割合） | 注意 | 警告 |
|---|---|---|---|
| 食材費 | 30% 以下 | 30〜35% | 35% より上 |
| 人件費 | 30% 以下 | 30〜40% | 40% より上 |
| 家賃 | 10% 以下 | 10〜15% | 15% より上 |

### 7. 置き場と境界
- `packages/adapters/presenters/` に置く。機能ごとに1ファイル（`header.ts`、`week-result.ts`、`map.ts`、`opening.ts`、`store-detail.ts`、`store-pl.ts`、`managers.ts`、`game-over.ts`、`format.ts`、`texts.ts`）。
- presenters は、application の型（Command など）を使ってもよいが、Command は送らない（送るのは app）。
- React に依存しない（adapters の決まり）。

## 楽しさへの効き方
- 効率化の快感：店舗損益計算書の色と、さばける数の「詰まり」の一言で、どこを直せばよいかがすぐわかる。
- カジュアルな地図：店の大きさ・外装・混み具合が、地図の上の建物と人の動きで見える。自分の店が育つのが、絵で伝わる。

## トレードオフ
- 表示用の文字列まで presenters で作ると、画面はただ並べるだけになる。代わりに、文言を変えるときは presenters を直すことになる。
- 3Dの描き方を presenters に入れないので、画面の側で見た目を自由に変えられる。代わりに、presenters の「見た目のヒント」の種類は、画面の設計と合わせる必要がある。

## もっともらしさのチェック
- 目安の数字（食材費3割、人件費3割、家賃1割）は、現実の目安に近い（C1、C3）。

## 再現しないものへの配慮
- 倒産の画面を、後味の悪いものにしない（#76）。数字と短い一言だけにする。

## 承認のときに決まったこと（2026-11-28、すべて提案どおり）
1. （決定：提案どおり）**街の区画（地図の見た目）。** いまの物件の位置は、立地の種類に関係なく、地図の上にばらばらに決まる。アイソメトリックな地図で「駅前」「商店街」「住宅地」「郊外」が、まとまった街並みに見えるには、立地ごとに区画を決める（例：真ん中に駅、そのまわりに商店街、外側に住宅地、端に郊外の大通り）必要がある。domain（#45 の物件の作り方）の変更になるので、別の詳細設計として出してよいか。
2. （決定：提案どおり）テキストの置き場を `presenters/texts.ts`（コードの中の1ファイル）にしてよいか。マスターデータ（content の JSON）に置く案もある。
3. （決定：提案どおり）店舗損益計算書の目安の数字（6章）でよいか。
4. （決定：提案どおり）新聞（#24）ができるまで、週の結果の画面のお知らせ（`notices`）で、その週の出来事を見せる案でよいか。
