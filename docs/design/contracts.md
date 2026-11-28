# contracts の型（GameState / GameEvent / Command / ポート / マスターデータ）

- 状態：承認済み（2026-11-28、オーナー。11章の未決事項はすべて提案どおり）
- issue：#39（親エピック #2）
- 層：主 B（関係 A）
- フェーズ：all（中身はフェーズ1で使う範囲。フェーズ2〜4は入れ物だけ）
- 前提：`docs/architecture.md` 5〜7章、`docs/coding-rules.md` 1〜4章、`docs/decisions/2026-11-21-phase1-open-items.md`（A4〜A6）、フェーズ1の承認済みの設計（`docs/design/` の各文書）

この文書は、`packages/domain/contracts/`、`packages/application/contracts/`、`packages/application/ports/` に置く型の案です。
承認されたら、#38 の仮の型をこの案で置き換えます。コードの中の数字（3週、104週など）は書かず、すべてマスターデータに置きます。

---

## 1. 方針

1. **事実だけを持つ。** フェーズを表す値は持たない（`docs/decisions/2026-11-17-phases-are-design-only.md`）。「上場しているか」「事業会社がいくつあるか」などの事実から、フェーズは読み取れる。
2. **プレーンデータだけ。** クラス、関数、`Map`、`Set`、`Date` を入れない。`GameState` は、そのまま JSON にして保存できる。
3. **ID で参照し合う。** エンティティは `Record<Id, Entity>` で持つ。ID はブランド型にする。
4. **プレイヤーと bot は同じ形。** bot の会社も、プレイヤーと同じ `Holding` / `Company` / `Store` で持つ。違うのは、誰が操作するか（`controller`）だけ。
5. **最初から「ホールディングス1つ・事業会社1つ・業態1つ」**（A6）。フェーズ1のプレイヤーも、この形で始まる。
6. **フェーズ4向けは入れ物だけ**（A5）。型の名前と置き場所だけを決め、中身はその段階の設計で決める。
7. **計算で出せるものは持たない。** たとえば、帳簿の額は「取得原価 − 減価償却の累計」で出せるので持たない。週の結果の画面の3つの数字も、週ごとの記録から出す。

## 2. 基本の型（`domain/contracts/ids.ts`、`domain/shared`）

```ts
// shared（#36）にあるもの：Brand、Yen、RngState

// ID（すべて string のブランド型）
type HoldingId = Brand<string, "HoldingId">;
type CompanyId = Brand<string, "CompanyId">;
type BrandId = Brand<string, "BrandId">;       // 会社が持つ業態（店の看板）
type StoreId = Brand<string, "StoreId">;
type PropertyId = Brand<string, "PropertyId">;
type TownId = Brand<string, "TownId">;
type ManagerId = Brand<string, "ManagerId">;   // 店長の候補も、雇ったあとも同じ ID
type DelegationId = Brand<string, "DelegationId">;
// マスターデータの ID
type FormatId = Brand<string, "FormatId">;             // 業態の種類（カフェなど）
type EquipmentTypeId = Brand<string, "EquipmentTypeId">; // コーヒーの機械、オーブンなど
type MenuCategoryId = Brand<string, "MenuCategoryId">;   // 飲み物、軽食など
type MenuItemId = Brand<string, "MenuItemId">;
type LocationKindId = Brand<string, "LocationKindId">;   // 駅前、商店街、住宅地、郊外の大通り沿い
type BotPersonalityId = Brand<string, "BotPersonalityId">;
type TraitTagId = Brand<string, "TraitTagId">;           // 業態の特徴のタグ（フェーズ4のシナジー用）

type Week = Brand<number, "Week">;   // ゲームを始めてからの週。0 から数える
type Tier = 1 | 2 | 3 | 4;           // 設備・内装・外装の段階（最低限 / 標準 / 上等 / 最上級）
type Score = number;                 // 0〜100 の値（士気、評判、満足度、店長の能力）
```

- ID は、`GameState.nextIdSeq`（通し番号）から `"store-12"` のように作る。乱数を使わないので、同じ操作なら同じ ID になる。
- お金はすべて `Yen`（円の整数。A4）。割合は `number`（0.1 なら1割）。

## 3. GameState（`domain/contracts/state.ts`）

```ts
interface GameState {
  readonly saveVersion: 1;          // セーブデータの版（9章）
  readonly seed: number;            // ゲームのシード。乱数はここから作る（8章）
  readonly week: Week;
  readonly nextIdSeq: number;
  readonly playerHoldingId: HoldingId;

  readonly holdings: Readonly<Record<HoldingId, Holding>>;
  readonly companies: Readonly<Record<CompanyId, Company>>;
  readonly brands: Readonly<Record<BrandId, CompanyBrand>>;
  readonly stores: Readonly<Record<StoreId, Store>>;
  readonly managers: Readonly<Record<ManagerId, Manager>>;
  readonly delegations: Readonly<Record<DelegationId, Delegation>>;
  readonly towns: Readonly<Record<TownId, Town>>;
  readonly properties: Readonly<Record<PropertyId, Property>>;
}
```

（会社が持つ業態は `CompanyBrand` と呼ぶ。ID のための `Brand<T, B>` 型と名前が重ならないようにするため）

### 3.1 ホールディングスと会社

```ts
interface Holding {
  readonly id: HoldingId;
  readonly name: string;
  readonly controller: Controller;
  readonly companyIds: readonly CompanyId[];   // フェーズ1〜3は1つ
  readonly facilities: Readonly<Record<string, Facility>>; // 入れ物（工場、配送、本部。フェーズ3〜4）
}

type Controller =
  | { readonly kind: "player" }
  | { readonly kind: "bot"; readonly personalityId: BotPersonalityId };

interface Company {
  readonly id: CompanyId;
  readonly holdingId: HoldingId;
  readonly name: string;
  readonly cash: Yen;
  readonly brandIds: readonly BrandId[];       // フェーズ1〜3は1つ
  readonly solvency: Solvency;
  readonly listing: Listing;                   // 上場しているかの事実
  readonly managerCandidates: readonly ManagerCandidate[];
  readonly cashFlowHistory: readonly CompanyWeekCashFlow[];
}

type Solvency =
  | { readonly kind: "solvent" }
  | { readonly kind: "grace"; readonly since: Week; readonly deadline: Week } // 現金がマイナス。猶予4週（E13）
  | { readonly kind: "bankrupt"; readonly at: Week };

type Listing = { readonly kind: "private" };   // フェーズ3で { kind: "listed", ... } を足す
type Facility = never;                         // フェーズ3〜4で中身を決める
```

### 3.2 業態

```ts
interface CompanyBrand {
  readonly id: BrandId;
  readonly companyId: CompanyId;
  readonly formatId: FormatId;   // 中身（メニュー、設備、特徴）はマスターデータの業態の定義を見る
  readonly name: string;         // 店の看板の名前（架空）
}
```

### 3.3 街と物件

```ts
interface Town {
  readonly id: TownId;
  readonly name: string;
}

interface Property {
  readonly id: PropertyId;
  readonly townId: TownId;
  readonly position: { readonly x: number; readonly y: number }; // 地図の上の位置
  readonly locationKindId: LocationKindId;
  readonly maxSeats: number;       // 広さ（席の上限）
  readonly footTraffic: number;    // 1週間に前を通る人の数
  readonly weeklyRent: Yen;
  readonly upfrontFee: Yen;        // 前金（戻ってこない）
  readonly listing: PropertyListing;
}

type PropertyListing =
  | { readonly kind: "available"; readonly expiresAt: Week } // 地図に並んでいる。2〜3週で消える
  | { readonly kind: "occupied"; readonly storeId: StoreId }; // 店が出た
```

- 地図に一度に並ぶのは6件（B5）。消えた物件は `properties` から外す。店が出た物件は残る（店は移れないので、物件は店の場所そのもの）。
- 物件は押さえられない（B6）。

### 3.4 店

```ts
interface Store {
  readonly id: StoreId;
  readonly companyId: CompanyId;
  readonly brandId: BrandId;
  readonly propertyId: PropertyId;
  readonly status: StoreStatus;
  readonly openedAt: Week | null;  // 開店した週（工事中は null）

  readonly equipment: Readonly<Record<EquipmentTypeId, EquipmentSlot>>; // 業態の設備の種類ごと
  readonly interior: OwnedFixture;
  readonly exterior: OwnedFixture;
  readonly seats: Seats;

  readonly priceLevel: number;     // 価格の水準（%）。80〜130、5刻み（C6）
  readonly staff: { readonly count: number; readonly hourlyWage: Yen };
  readonly morale: Score;          // 店の士気（D2）
  readonly reputation: Score;      // 評判
  readonly managerId: ManagerId | null;

  readonly plHistory: readonly StoreWeekPl[]; // 週ごとの店舗損益計算書（5章）
}

type StoreStatus =
  | { readonly kind: "constructing"; readonly completesAt: Week }   // 出店の工事（3週）
  | { readonly kind: "open" }
  | { readonly kind: "renovating"; readonly completesAt: Week; readonly work: RenovationWork } // 改装（2週）
  | { readonly kind: "closed"; readonly at: Week };

// 改装でやること。工事が終わった週に反映する
type RenovationWork =
  | { readonly target: "equipment"; readonly equipmentTypeId: EquipmentTypeId; readonly tier: Tier; readonly financing: Financing }
  | { readonly target: "interior"; readonly tier: Tier }
  | { readonly target: "exterior"; readonly tier: Tier }
  | { readonly target: "seats"; readonly count: number };

type Financing = "purchase" | "lease";
```

### 3.5 設備・内装・外装・席の持ち方

```ts
// 買ったもの。減価償却は2年・残存価値10%（#14）。帳簿の額 = acquisitionCost − depreciatedTotal
interface DepreciableAsset {
  readonly acquisitionCost: Yen;
  readonly depreciatedTotal: Yen;
  readonly depreciationStartsAt: Week | null; // 開店した週、または改装が終わった週。工事中は null
}

interface Lease {
  readonly weeklyPayment: Yen;
  readonly startedAt: Week;
  readonly endsAt: Week;          // 2年（104週）で固定
  readonly renewals: number;      // 借りなおした回数（借りなおしは元の2割）
  readonly originalWeeklyPayment: Yen;
}

interface EquipmentSlot {
  readonly tier: Tier;
  readonly holding:
    | { readonly kind: "purchased"; readonly asset: DepreciableAsset }
    | { readonly kind: "leased"; readonly lease: Lease };
}

interface OwnedFixture {          // 内装・外装。買うだけで、売れない
  readonly tier: Tier;
  readonly assets: readonly DepreciableAsset[]; // 改装で上げた分を足していく（11章の1）
}

interface Seats {
  readonly count: number;         // 物件の maxSeats まで
  readonly assets: readonly DepreciableAsset[];
}
```

### 3.6 店長と候補

```ts
interface ManagerAbilities {
  readonly operations: Score;  // 運営
  readonly coaching: Score;    // 接客の指導
  readonly leadership: Score;  // 人をまとめる力（D4）
}

interface Manager {
  readonly id: ManagerId;
  readonly companyId: CompanyId;
  readonly name: string;
  readonly abilities: ManagerAbilities;
  readonly weeklySalary: Yen;     // プレイヤーが調整できる（D6）
  readonly marketSalary: Yen;     // 相場。給料の幅（80〜200%）と士気の計算に使う
  readonly hiredAt: Week;
  readonly weeksAsManager: number; // 経験。少しずつ能力が伸びる
  readonly storeId: StoreId | null;
}

interface ManagerCandidate {
  readonly id: ManagerId;
  readonly name: string;
  readonly abilities: ManagerAbilities;
  readonly askingSalary: Yen;
  readonly availableUntil: Week;  // 候補は定期的に入れ替わる
}
```

### 3.7 権限移譲

「誰に、どの範囲を、どの方針で任せているか」を表す（architecture 6章）。フェーズ1は「店長に、その店の店員の人数と価格を任せる」だけ（D8）。

```ts
interface Delegation {
  readonly id: DelegationId;
  readonly delegate: { readonly kind: "manager"; readonly managerId: ManagerId }; // フェーズ2で COO などを足す
  readonly scope: { readonly kind: "store"; readonly storeId: StoreId };          // フェーズ2で会社全体などを足す
  readonly duties: readonly DelegatedDuty[];
  readonly policy: { readonly kind: "standard" };                                  // 任せ方の方針。あとで足す
}

type DelegatedDuty = "staffCount" | "priceLevel"; // フェーズ2で "managerAppointment"（店長の選任）などを足す
```

- 店長を解雇したら、その店長への `Delegation` は消える。
- プレイヤーが店員の人数か価格を手で変えたら、その項目は `duties` から外れる（D8）。

## 4. GameEvent（`domain/contracts/events.ts`）

1ティック、または1つの操作で起きたこと。週の結果の画面、新聞（#24）、通知の材料になる。どれも `week` を持つ。

```ts
type GameEvent =
  // 出店・改装・閉店
  | { type: "storeConstructionStarted"; week: Week; storeId: StoreId; companyId: CompanyId }
  | { type: "storeOpened"; week: Week; storeId: StoreId; companyId: CompanyId }
  | { type: "renovationStarted"; week: Week; storeId: StoreId; work: RenovationWork }
  | { type: "renovationCompleted"; week: Week; storeId: StoreId; work: RenovationWork }
  | { type: "storeClosed"; week: Week; storeId: StoreId; companyId: CompanyId }
  // 店の調整（bot の値下げなどは新聞の材料になる）
  | { type: "priceLevelChanged"; week: Week; storeId: StoreId; from: number; to: number; by: "owner" | "delegate" }
  | { type: "staffCountChanged"; week: Week; storeId: StoreId; from: number; to: number; by: "owner" | "delegate" }
  | { type: "hourlyWageChanged"; week: Week; storeId: StoreId; from: Yen; to: Yen }
  // 店長
  | { type: "managerAppointed"; week: Week; managerId: ManagerId; storeId: StoreId }
  | { type: "managerDismissed"; week: Week; managerId: ManagerId; storeId: StoreId | null }
  | { type: "managerSalaryChanged"; week: Week; managerId: ManagerId; from: Yen; to: Yen }
  // リース
  | { type: "leaseTerminatedEarly"; week: Week; storeId: StoreId; equipmentTypeId: EquipmentTypeId; remaining: Yen; penalty: Yen }
  | { type: "leaseRenewed"; week: Week; storeId: StoreId; equipmentTypeId: EquipmentTypeId; weeklyPayment: Yen }
  // お金と倒産
  | { type: "cashWentNegative"; week: Week; companyId: CompanyId; deadline: Week }
  | { type: "solvencyRecovered"; week: Week; companyId: CompanyId }
  | { type: "companyBankrupt"; week: Week; companyId: CompanyId };
```

（実際のコードでは、各プロパティに `readonly` を付ける）

- 週の売上や利益は、イベントにしない。店の `plHistory` と会社の `cashFlowHistory` から読む。
- 新聞の「自分の店の節目」のイベントは、#24 の設計で足す。

## 5. 週ごとの記録（店舗損益計算書と CF）

```ts
interface StoreWeekPl {
  readonly week: Week;
  readonly customers: number;        // 実際に入れた客
  readonly lostCustomers: number;    // 取りこぼし（C4）
  readonly satisfaction: { readonly food: Score; readonly service: Score; readonly value: Score; readonly comfort: Score; readonly overall: Score }; // C5
  readonly sales: Yen;
  readonly costOfSales: { readonly ingredients: Yen };
  readonly sga: {                    // 販売費及び一般管理費（E2）
    readonly staffWages: Yen;
    readonly managerSalary: Yen;
    readonly rent: Yen;
    readonly depreciation: Yen;
    readonly lease: Yen;
    readonly upfrontFee: Yen;
    readonly other: Yen;             // 設備・内装の維持費など
  };
  readonly extraordinaryLosses: {    // 特別損失
    readonly leasePenalty: Yen;
    readonly lossOnSale: Yen;
    readonly writeOff: Yen;          // 閉店のときの、内装・外装の帳簿の残り
  };
}

interface CompanyWeekCashFlow {
  readonly week: Week;
  readonly cashIn: Yen;              // 売上、設備を売ったお金
  readonly cashOut: Yen;             // 費用の支払い、前金、工事代、設備の購入、リースの精算
  readonly endingCash: Yen;
}
```

- 売上総利益、営業利益、純利益は持たない。この記録から計算する（domain の関数として用意する）。
- 店舗損益計算書の「今週 / 直近4週 / 開店から」と「先週との差」は、`plHistory` から出す。
- 週の結果の画面（全店舗の集計の週間売上高・週間純利益・CF）も、この2つから出す。

## 6. マスターデータ（`domain/contracts/master-data.ts`）

`packages/content/data/` の JSON を、adapters が Zod で検証して、この型で渡す。

```ts
interface MasterData {
  readonly rules: Rules;
  readonly locationKinds: Readonly<Record<LocationKindId, LocationKindDef>>;
  readonly formats: Readonly<Record<FormatId, FormatDef>>;
  readonly equipmentTypes: Readonly<Record<EquipmentTypeId, EquipmentTypeDef>>;
  readonly interiorTiers: TierTable<InteriorTierDef>;
  readonly exteriorTiers: TierTable<ExteriorTierDef>;
  readonly seats: SeatsDef;
  readonly town: TownDef;
  readonly managers: ManagerRulesDef;
  readonly bots: BotsDef;
  readonly customers: CustomerModelDef; // 客の来店と満足度の式の係数（#15）
  readonly traitTags: Readonly<Record<TraitTagId, { readonly name: string }>>;
}

type TierTable<T> = readonly [T, T, T, T]; // 4段階

// オーナーが決めたルールの数字も、ここに置く
interface Rules {
  readonly startingCash: Yen;               // 1つの額に固定（E11）
  readonly constructionWeeks: number;       // 3
  readonly renovationWeeks: number;         // 2
  readonly depreciationWeeks: number;       // 104
  readonly residualRate: number;            // 0.1
  readonly leaseWeeks: number;              // 104
  readonly leaseEarlyTerminationPenaltyRate: number; // 0.1（残りのリース料の1割）
  readonly leaseRenewalRate: number;        // 0.2（元のリース料の2割）
  readonly upgradePremiumRate: number;      // 上の段階に上げるときの割増（11章の1）
  readonly graceWeeks: number;              // 4（E13）
  readonly priceLevel: { readonly min: number; readonly max: number; readonly step: number; readonly default: number }; // 80, 130, 5, 100
  readonly wageRangeRate: { readonly min: number; readonly max: number }; // 0.8, 2.0（D1。店長の給料にも使う）
  readonly randomSpread: number;            // 0.05（C3）
  readonly operatingHoursPerWeek: number;   // 営業時間（固定）
  readonly morale: MoraleRulesDef;          // 0〜100、時給を上げたときの鈍り方、解雇で下がる量、戻る速さ
}

interface LocationKindDef {
  readonly name: string;
  readonly footTraffic: Range;
  readonly weeklyRent: Range;
  readonly upfrontFee: Range;
  readonly maxSeats: Range;
}

interface FormatDef {
  readonly name: string;
  readonly categories: Readonly<Record<MenuCategoryId, {
    readonly name: string;
    readonly equipmentTypeId: EquipmentTypeId;  // この区分を出す設備（飲み物 → コーヒーの機械）
    readonly perCustomer: number;               // 客1人あたりの数（例：飲み物1、軽食0.5）
  }>>;
  readonly menu: Readonly<Record<MenuItemId, {
    readonly name: string;
    readonly categoryId: MenuCategoryId;
    readonly defaultPrice: Yen;
    readonly ingredientCost: Yen;
  }>>;
  readonly locationAffinity: Readonly<Record<LocationKindId, number>>; // 立地との相性（B4。フェーズ1で計算に使う特徴はこれだけ）
  readonly traits: {                            // フェーズ4のシナジー用。フェーズ1はデータとして持つだけ
    readonly ingredients: readonly TraitTagId[];
    readonly cookingMethods: readonly TraitTagId[];
    readonly locations: readonly LocationKindId[];
    readonly timeSlots: readonly TraitTagId[];
    readonly customerSegments: readonly TraitTagId[];
    readonly serviceStyles: readonly TraitTagId[];
  };
  readonly defaultStaffCount: number;
  readonly marketHourlyWage: Yen;
}

interface EquipmentTypeDef {
  readonly name: string;                   // 一般名詞（実在の製品名は使わない）
  readonly cookingMethods: readonly TraitTagId[]; // 設備の「調理のしかた」（#25）
  readonly tiers: TierTable<{
    readonly name: string;
    readonly price: Yen;
    readonly weeklyLeasePayment: Yen;
    readonly capacityPerWeek: number;      // 1週間に出せる数
    readonly weeklyUpkeep: Yen;
  }>;
}

interface InteriorTierDef { readonly name: string; readonly price: Yen; readonly comfort: number; readonly priceTolerance: number; readonly weeklyUpkeep: Yen }
interface ExteriorTierDef { readonly name: string; readonly price: Yen; readonly attraction: number; readonly weeklyUpkeep: Yen }
interface SeatsDef { readonly pricePerSeat: Yen; readonly turnsPerWeekPerSeat: number }
interface TownDef { readonly name: string; readonly width: number; readonly height: number; readonly listingsShown: number; readonly listingLifetimeWeeks: Range; readonly locationWeights: Readonly<Record<LocationKindId, number>> }
interface ManagerRulesDef { readonly namePool: { readonly family: readonly string[]; readonly given: readonly string[] }; readonly candidateCount: number; readonly candidateLifetimeWeeks: Range; readonly abilities: Range; readonly salaryByAbility: { readonly base: Yen; readonly perPoint: Yen }; readonly growthPerWeek: number }
interface BotsDef { readonly personalities: Readonly<Record<BotPersonalityId, BotPersonalityDef>>; readonly companies: readonly { readonly name: string; readonly brandName: string; readonly formatId: FormatId; readonly personalityId: BotPersonalityId; readonly initialStores: number }[] }
type Range = { readonly min: number; readonly max: number };
```

- `BotPersonalityDef`、`CustomerModelDef`、`MoraleRulesDef` の中身（係数）は、それぞれの system の詳細設計で決める。contracts には名前だけを置き、最初は中身の決まった係数だけを持つ。
- 表示する文字（業態名、設備名、段階名など）もマスターデータに置く（coding-rules 2章）。

## 7. Command（`application/contracts/commands.ts`）

プレイヤーの操作。bot も同じ Command を出す（bot の system が Command を作り、同じ処理を通す。11章の6）。

```ts
type Command =
  | { type: "openStore"; companyId: CompanyId; propertyId: PropertyId; brandId: BrandId;
      equipment: Readonly<Record<EquipmentTypeId, { tier: Tier; financing: Financing }>>;
      interiorTier: Tier; exteriorTier: Tier; seats: number }
  | { type: "startRenovation"; storeId: StoreId; work: RenovationWork }
  | { type: "closeStore"; storeId: StoreId }
  | { type: "setPriceLevel"; storeId: StoreId; priceLevel: number }
  | { type: "setStaffCount"; storeId: StoreId; count: number }
  | { type: "setHourlyWage"; storeId: StoreId; hourlyWage: Yen }
  | { type: "appointManager"; storeId: StoreId; candidateId: ManagerId }
  | { type: "assignManager"; storeId: StoreId; managerId: ManagerId }   // 雇っている店長を別の店へ
  | { type: "dismissManager"; managerId: ManagerId }
  | { type: "setManagerSalary"; managerId: ManagerId; weeklySalary: Yen }
  | { type: "setDelegation"; storeId: StoreId; duty: DelegatedDuty; delegated: boolean };

type CommandResult =
  | { ok: true; state: GameState; events: readonly GameEvent[] }
  | { ok: false; error: CommandError };

type CommandError =
  | { kind: "insufficientCash"; required: Yen; available: Yen }   // 前金 + 工事代が払えない
  | { kind: "propertyUnavailable" }
  | { kind: "storeNotOpen" }                // 工事中・改装中・閉店した店への操作
  | { kind: "outOfRange"; field: string }   // 価格の水準、時給、給料、席の数が幅の外
  | { kind: "noManager" }                   // 店長がいないのに任せようとした
  | { kind: "notFound"; id: string }
  | { kind: "bankrupt" };
```

- `applyCommand` は `CommandResult` を返す（11章の5で決定）。architecture 5.2 の書きかえは別の PR で提案する。
- 操作は次の週の計算から効く（#12）。価格や人数は、Command を受けた時点で状態を変え、計算は「次の週へ」で行う。

## 8. 乱数とコンテキスト

```ts
// domain/contracts
interface TickContext {
  readonly content: MasterData;
  readonly rng: RngState;     // その system 専用の乱数
}
interface CommandContext {
  readonly content: MasterData;
}
type System = (state: GameState, ctx: TickContext) => { state: GameState; events: readonly GameEvent[] };
```

- **乱数の状態を GameState に持たず、シードから毎回作る案。** application の `tick` が、system ごとに `deriveRng(seed, week, "bot")` のように乱数を作って `ctx` で渡す。
  - 乱数は「シード・週・system の名前」だけで決まる。保存して読み込んでも同じ結果になる（architecture 7章）。
  - system を足しても、ほかの system の乱数がずれない。
  - `deriveRng` は `domain/shared` に足す（文字列からの32ビットのハッシュ）。
- Command は乱数を使わない。店長の候補や物件の入れ替わりは、tick の中で作る。

## 9. ポート（`application/ports/`）

```ts
type SaveSlotId = Brand<string, "SaveSlotId">;

interface SaveRepository {
  save(slot: SaveSlotId, state: GameState): Promise<void>;
  load(slot: SaveSlotId): Promise<unknown | null>; // 古い版のデータもあるので unknown で受ける
  list(): Promise<readonly { slot: SaveSlotId; week: Week; savedAt: string }[]>;
}

interface ContentSource {
  load(): MasterData;   // 検証済み
}
```

- **セーブの版**：`saveVersion` を1から始める。型を変えたら版を上げ、adapters の persistence に「1つ前の版 → 次の版」の変換を足していく。読み込みは Zod で検証してから `GameState` にする。
- `savedAt`（保存した実時間）は app が付ける。domain と application は実時間を使わない。

## 10. 初期状態

`createInitialState(seed, content)` を domain に置く。

- プレイヤー：ホールディングス1つ・会社1つ・業態（カフェ）1つ。現金は `rules.startingCash`。店はまだない。
- bot：`bots.companies` の数だけ（カフェの会社3社：E6）。それぞれ同じ形で、1〜2店を開店済みの状態で持つ。
- 街1つと、地図に並ぶ物件6件。

## 11. 承認のときに決まったこと（2026-11-28、すべて提案どおり）

1. （決定：提案どおり）**設備・内装・外装を上の段階に上げるときのお金。** 設計には「差額より少し高くつく」とある。案：「新しい段階の値段 − 今の段階の値段」に割増（`upgradePremiumRate`）をかけた額を払い、それを新しい資産として足す。今の資産は、そのまま減価償却を続ける。リースの設備を上げる場合は、今のリースを途中でやめる扱いにする。
2. （決定：提案どおり）**席の費用。** 案：席は1席ごとの値段で買い、内装と同じく減価償却する（リースはできない）。
3. （決定：提案どおり）**改装は、1つの店で同時に1つだけか。** 案：1つだけ。
4. （決定：提案どおり）**リースの期間が終わったとき。** 案：何もしなければ、元の2割で自動で借りなおす。返して買いなおすのはプレイヤーの操作にする。フェーズ1（40週）では期間の終わりが来ないので、詳しくはあとで決めてもよい。
5. （決定：提案どおり）**Command の結果の型。** architecture 5.2 の `Result` に代えて、受け付けられない操作を表せる `CommandResult` を使ってよいか。architecture の書きかえが要るなら、その提案も出す。
6. （決定：提案どおり）**bot の操作も Command を通すか。** 案：通す。bot だけのずるい動きがなくなり、同じルールで動く（#19）。
7. （決定：提案どおり）**乱数をシードから作る案（8章）でよいか。** coding-rules 4章の「乱数は ctx 経由」に合う。
8. （決定：提案どおり）**週ごとの記録をどこまで持つか。** 案：フェーズ1は全部持つ。店が増えてセーブが重くなったら、古い週をまとめる設計を別に出す。
9. （決定：提案どおり）**設備だけを売る操作を入れるか。** 倒産の猶予のあいだの立て直しに「設備の売却」がある（E13）。案：フェーズ1は閉店のときだけ売れる。営業中の店から設備を外すと出せる数がなくなるため。
10. （決定：提案どおり）**店長が雇われる会社。** 案：店長は会社に雇われ、店に置かれる（`companyId` と `storeId`）。閉店したときは、店に置かれていない店長として残る。
