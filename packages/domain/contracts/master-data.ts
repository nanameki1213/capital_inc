// マスターデータの型（docs/design/contracts.md 6章）。packages/content の JSON を adapters が Zod で検証して渡す。
// バランスの数字も、オーナーが決めたルールの数字も、すべてここを通す（coding-rules 2章）。
import type { Yen } from "../shared/money";
import type {
  BotPersonalityId,
  EquipmentTypeId,
  FormatId,
  LocationKindId,
  MenuCategoryId,
  MenuItemId,
  Range,
  Score,
  Tier,
  TraitTagId,
} from "./ids";

export interface MasterData {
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
  /** 客の来店と満足度の式の係数（#15）。 */
  readonly customers: CustomerModelDef;
  readonly traitTags: Readonly<Record<TraitTagId, { readonly name: string }>>;
  /** 任された店長の判断の係数（#64）。 */
  readonly delegate: DelegateRulesDef;
  /** 店舗損益計算書の目安（#78、E3）。売上に対する割合。 */
  readonly plBenchmarks: PlBenchmarksDef;
}

/** target 以下なら目安どおり、caution 以下なら注意、それより上なら警告（#78）。 */
export interface PlBenchmarkDef {
  readonly target: number;
  readonly caution: number;
}

export interface PlBenchmarksDef {
  readonly ingredients: PlBenchmarkDef;
  /** 人件費（店員 ＋ 店長） */
  readonly staff: PlBenchmarkDef;
  readonly rent: PlBenchmarkDef;
}

export interface DelegateRulesDef {
  /** 取りこぼしが客のこの割合を超え、人手が詰まりなら1人増やす。 */
  readonly addStaffLostRate: number;
  /** 人手の見込みの余裕が、この人数分を超えたら1人減らす。 */
  readonly removeStaffSlack: number;
  /** 価格を見なおす間隔（週）。 */
  readonly priceReviewEveryWeeks: number;
  /** 取りこぼしが客のこの割合を超えたら値上げする。 */
  readonly raisePriceLostRate: number;
}

/** 4段階。添字 0 が段階 1。 */
export type TierTable<T> = readonly [T, T, T, T];

export interface Rules {
  readonly startingCash: Yen;
  /** プレイヤーが始める業態（カフェに固定：#20）。 */
  readonly startingFormatId: FormatId;
  readonly constructionWeeks: number;
  readonly renovationWeeks: number;
  readonly depreciationWeeks: number;
  readonly residualRate: number;
  readonly leaseWeeks: number;
  readonly leaseEarlyTerminationPenaltyRate: number;
  readonly leaseRenewalRate: number;
  /** 上の段階に上げるときの割増（contracts.md 11章の1）。 */
  readonly upgradePremiumRate: number;
  readonly graceWeeks: number;
  readonly priceLevel: {
    readonly min: number;
    readonly max: number;
    readonly step: number;
    readonly default: number;
  };
  /** 相場に対する時給・店長の給料の幅（D1、D6）。 */
  readonly wageRangeRate: Range;
  readonly randomSpread: number;
  readonly operatingHoursPerWeek: number;
  /** 店員の人数の上限（#61）。 */
  readonly maxStaffCount: number;
  readonly morale: MoraleRulesDef;
}

export interface LocationKindDef {
  readonly name: string;
  readonly footTraffic: Range;
  readonly weeklyRent: Range;
  readonly upfrontFee: Range;
  readonly maxSeats: Range;
}

export interface MenuCategoryDef {
  readonly name: string;
  /** この区分を出す設備（例：飲み物 → コーヒーの機械）。 */
  readonly equipmentTypeId: EquipmentTypeId;
  /** 客1人あたりの数（例：飲み物 1、軽食 0.5）。 */
  readonly perCustomer: number;
}

export interface MenuItemDef {
  readonly name: string;
  readonly categoryId: MenuCategoryId;
  readonly defaultPrice: Yen;
  readonly ingredientCost: Yen;
}

export interface FormatDef {
  readonly name: string;
  readonly categories: Readonly<Record<MenuCategoryId, MenuCategoryDef>>;
  readonly menu: Readonly<Record<MenuItemId, MenuItemDef>>;
  /** 立地との相性（B4）。フェーズ1で計算に使う特徴はこれだけ。 */
  readonly locationAffinity: Readonly<Record<LocationKindId, number>>;
  /** フェーズ4のシナジー用。フェーズ1はデータとして持つだけ。 */
  readonly traits: {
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

export interface EquipmentTierDef {
  readonly name: string;
  readonly price: Yen;
  readonly weeklyLeasePayment: Yen;
  /** 1週間に出せる数。 */
  readonly capacityPerWeek: number;
  readonly weeklyUpkeep: Yen;
}

export interface EquipmentTypeDef {
  /** 一般名詞。実在の製品名は使わない。 */
  readonly name: string;
  /** 設備の「調理のしかた」（#25）。 */
  readonly cookingMethods: readonly TraitTagId[];
  readonly tiers: TierTable<EquipmentTierDef>;
}

export interface InteriorTierDef {
  readonly name: string;
  readonly price: Yen;
  readonly comfort: number;
  readonly priceTolerance: number;
  readonly weeklyUpkeep: Yen;
}

export interface ExteriorTierDef {
  readonly name: string;
  readonly price: Yen;
  readonly attraction: number;
  readonly weeklyUpkeep: Yen;
}

export interface SeatsDef {
  readonly pricePerSeat: Yen;
  readonly turnsPerWeekPerSeat: number;
}

export interface TownDef {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  /** 街の区画を、文字で描いた地図（height 行 × width 文字）。文字の意味は legend（#79）。 */
  readonly layout: readonly string[];
  readonly legend: Readonly<Record<string, TownCellDef>>;
  /** 駅などの目印の建物（#79）。 */
  readonly landmarks: Readonly<Record<string, { readonly name: string }>>;
  readonly listingsShown: number;
  readonly listingLifetimeWeeks: Range;
  readonly locationWeights: Readonly<Record<LocationKindId, number>>;
}

/** 地図の1マスの種類（#79）。物件を置けるのは location のマスだけ。 */
export type TownCellDef =
  | { readonly kind: "location"; readonly locationKindId: LocationKindId }
  | { readonly kind: "road" }
  | { readonly kind: "landmark"; readonly landmarkId: string }
  | { readonly kind: "empty" };

export interface ManagerRulesDef {
  readonly namePool: { readonly family: readonly string[]; readonly given: readonly string[] };
  readonly candidateCount: number;
  readonly candidateLifetimeWeeks: Range;
  readonly abilities: Range;
  readonly salaryByAbility: { readonly base: Yen; readonly perPoint: Yen };
  readonly growthPerWeek: number;
  /** 候補の能力 ＋＝ (会社の店の評判の平均 − 50) × この値（#63）。 */
  readonly reputationBonusPerPoint: number;
}

export interface BotCompanyDef {
  readonly name: string;
  readonly brandName: string;
  readonly formatId: FormatId;
  readonly personalityId: BotPersonalityId;
  readonly initialStores: number;
  /** 最初の現金（#45）。 */
  readonly startingCash: Yen;
}

export interface BotsDef {
  readonly personalities: Readonly<Record<BotPersonalityId, BotPersonalityDef>>;
  readonly companies: readonly BotCompanyDef[];
}

// 以下の係数の中身は、それぞれの system の詳細設計で決める（contracts.md 6章）。
// いまは名前だけを置き、決まった係数から足していく。

/** bot の性格（安売り型、高級型など）の係数。#19 の詳細設計で決める。 */
export interface BotPersonalityDef {
  readonly name: string;
  /** 最初の店の設備・内装・外装の段階（#45）。 */
  readonly initialTier: Tier;
  /** 価格の水準（%）（#45）。 */
  readonly priceLevel: number;
  /** 最初の店の評判（#45）。 */
  readonly initialReputation: Score;
  // 以下は #74（競合 bot の動き）
  /** 価格を動かせる幅（%）。 */
  readonly priceRange: Range;
  /** 開店から何週ごとに価格を見なおすか。 */
  readonly priceReviewEveryWeeks: number;
  /** 店長の候補の選び方。cheapest：希望の給料が一番安い、best：能力の平均が一番高い、value：能力の平均 ÷ 給料が一番高い。 */
  readonly managerPreference: "cheapest" | "best" | "value";
  /** 物件の選び方。traffic：人通り × 相性、value：人通り × 相性 ÷ 家賃。 */
  readonly sitePreference: "traffic" | "value";
  readonly expansion: {
    readonly maxStores: number;
    readonly minWeeksBetweenOpenings: number;
    /** 現金がこの倍数 × 出店にかかるお金以上あれば出店する。 */
    readonly cashMultiplier: number;
  };
  readonly closing: { readonly minWeeksOpen: number; readonly lossWeeks: number };
}

/** 客の来店と満足度の式の係数。式の係数は #15 の詳細設計で足す。 */
export interface CustomerModelDef {
  /** 開店した店の評判の最初の値（#45）。 */
  readonly initialReputation: Score;
  // 以下は #51（客の来店と満足度）
  /** 前を通る人のうち、立ち寄る割合。 */
  readonly captureRate: number;
  /** 価格の弾力。価格の効き ＝ 実質の価格 ^ (−弾力)。 */
  readonly priceElasticity: number;
  /** 初めての客の割合（残りが常連）。 */
  readonly newcomerShare: number;
  /** 外装の効きが 1 になる「目を引く力」。 */
  readonly exteriorReference: number;
  /** 評判の効きが 1 になる評判。 */
  readonly reputationReference: number;
  readonly competition: { readonly radius: number; readonly strength: number };
  /** 店員1人・1時間あたりにさばける客。 */
  readonly servePerStaffHour: number;
  /** 士気の効き ＝ base + perPoint × 士気。 */
  readonly moraleCapacity: { readonly base: number; readonly perPoint: number };
  /** 店長の効き ＝ 1 + 運営の力 × この値。 */
  readonly managerCapacityPerPoint: number;
  /** 満足度の「料理」。設備の段階ごとの値。 */
  readonly foodByTier: TierTable<Score>;
  readonly service: {
    readonly moraleWeight: number;
    readonly coachingWeight: number;
    /** 店長がいないときの「接客の指導」。 */
    readonly coachingWithoutManager: Score;
  };
  /** 値ごろ感 ＝ atStandard − perPriceRate × (実質の価格 − 1)。 */
  readonly value: { readonly atStandard: Score; readonly perPriceRate: number };
  /** 混み具合の減点 ＝ max(0, 埋まり具合 − threshold) × penaltyPerRate。 */
  readonly crowding: { readonly threshold: number; readonly penaltyPerRate: number };
  /** 評判が満足度に近づく速さ（#53）。上がるときと下がるときで分ける。 */
  readonly reputation: { readonly riseRate: number; readonly fallRate: number };
}

/** 士気の係数（0〜100、時給を上げたときの鈍り方、解雇で下がる量、戻る速さ）。#17 の詳細設計で決める。 */
export interface MoraleRulesDef {
  readonly min: number;
  readonly max: number;
  readonly initial: number;
  /** 人数を減らしたときに下がる量 ＝ この値 × 減らした割合（#61）。 */
  readonly cutShockPerRate: number;
  // 以下は #62（士気の動き）。近づく先 ＝ initial ＋ 時給の効き ＋ 店長の効き
  /** 時給を上げたときの効きの最大。 */
  readonly wageBonusMax: number;
  /** 時給を上げたときの効きの鈍り方。効き ＝ 最大 × (1 − e^(−(時給の比 − 1) ÷ この値))。 */
  readonly wageBonusScale: number;
  /** 時給を下げたときの重さ。効き ＝ −この値 × (1 − 時給の比)。 */
  readonly wagePenaltyPerRate: number;
  /** 店長の効き ＝ 人をまとめる力 × この値。 */
  readonly leadershipPerPoint: number;
  /** 毎週、近づく先との差のこの割合だけ寄る。 */
  readonly approachRate: number;
  /** 店長を解雇したときに下がる量 ＝ min(max, base ＋ perWeek × 店長として働いた週数)。 */
  readonly dismissal: { readonly base: number; readonly perWeek: number; readonly max: number };
}
