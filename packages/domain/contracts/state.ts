// GameState（docs/design/contracts.md 3章、5章）。プレーンデータだけで、そのまま JSON にできる。
import type { Yen } from "../shared/money";
import type { Week } from "../shared/week";
import type {
  BotPersonalityId,
  BrandId,
  CompanyId,
  DelegationId,
  EquipmentTypeId,
  Financing,
  FormatId,
  HoldingId,
  LocationKindId,
  ManagerId,
  PropertyId,
  Score,
  StoreId,
  Tier,
  TownId,
} from "./ids";

export interface GameState {
  /** セーブデータの版。型を変えたら上げる（contracts.md 9章）。 */
  readonly saveVersion: 1;
  /** ゲームのシード。乱数は deriveRng でここから作る（contracts.md 8章）。 */
  readonly seed: number;
  readonly week: Week;
  /** ID の通し番号。乱数を使わずに ID を作るため。 */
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

// ---- ホールディングスと会社（3.1） ----

export interface Holding {
  readonly id: HoldingId;
  readonly name: string;
  readonly controller: Controller;
  /** フェーズ1〜3は1つ。 */
  readonly companyIds: readonly CompanyId[];
  /** 工場・配送・本部の入れ物。中身はフェーズ3〜4で決める。 */
  readonly facilities: Readonly<Record<string, Facility>>;
}

export type Controller =
  { readonly kind: "player" } | { readonly kind: "bot"; readonly personalityId: BotPersonalityId };

export interface Company {
  readonly id: CompanyId;
  readonly holdingId: HoldingId;
  readonly name: string;
  readonly cash: Yen;
  /** フェーズ1〜3は1つ。 */
  readonly brandIds: readonly BrandId[];
  readonly solvency: Solvency;
  readonly listing: Listing;
  readonly managerCandidates: readonly ManagerCandidate[];
  readonly cashFlowHistory: readonly CompanyWeekCashFlow[];
}

export type Solvency =
  | { readonly kind: "solvent" }
  /** 現金がマイナス。deadline までに戻らなければ倒産（E13）。 */
  | { readonly kind: "grace"; readonly since: Week; readonly deadline: Week }
  | { readonly kind: "bankrupt"; readonly at: Week };

/** 上場しているかの事実。フェーズ3で listed を足す。 */
export type Listing = { readonly kind: "private" };

/** フェーズ3〜4で中身を決める入れ物。 */
export type Facility = never;

// ---- 業態（3.2） ----

export interface CompanyBrand {
  readonly id: BrandId;
  readonly companyId: CompanyId;
  /** メニュー・設備・特徴は、マスターデータの業態の定義を見る。 */
  readonly formatId: FormatId;
  /** 店の看板の名前（架空）。 */
  readonly name: string;
}

// ---- 街と物件（3.3） ----

export interface Town {
  readonly id: TownId;
  readonly name: string;
}

export interface Property {
  readonly id: PropertyId;
  readonly townId: TownId;
  readonly position: { readonly x: number; readonly y: number };
  readonly locationKindId: LocationKindId;
  /** 広さ（席の上限）。 */
  readonly maxSeats: number;
  /** 1週間に前を通る人の数。 */
  readonly footTraffic: number;
  readonly weeklyRent: Yen;
  /** 前金（戻ってこない）。 */
  readonly upfrontFee: Yen;
  readonly listing: PropertyListing;
}

export type PropertyListing =
  | { readonly kind: "available"; readonly expiresAt: Week }
  | { readonly kind: "occupied"; readonly storeId: StoreId };

// ---- 店（3.4、3.5） ----

export interface Store {
  readonly id: StoreId;
  readonly companyId: CompanyId;
  readonly brandId: BrandId;
  readonly propertyId: PropertyId;
  readonly status: StoreStatus;
  /** 開店した週。工事中は null。 */
  readonly openedAt: Week | null;

  readonly equipment: Readonly<Record<EquipmentTypeId, EquipmentSlot>>;
  readonly interior: OwnedFixture;
  readonly exterior: OwnedFixture;
  readonly seats: Seats;

  /** 価格の水準（%）。幅と刻みはマスターデータ（C6）。 */
  readonly priceLevel: number;
  readonly staff: { readonly count: number; readonly hourlyWage: Yen };
  readonly morale: Score;
  readonly reputation: Score;
  readonly managerId: ManagerId | null;

  readonly plHistory: readonly StoreWeekPl[];
}

export type StoreStatus =
  | { readonly kind: "constructing"; readonly completesAt: Week }
  | { readonly kind: "open" }
  | { readonly kind: "renovating"; readonly completesAt: Week; readonly work: RenovationWork }
  | { readonly kind: "closed"; readonly at: Week };

/** 改装でやること。工事が終わった週に反映する。1つの店で同時に1つだけ（11章の3）。 */
export type RenovationWork =
  | {
      readonly target: "equipment";
      readonly equipmentTypeId: EquipmentTypeId;
      readonly tier: Tier;
      readonly financing: Financing;
    }
  | { readonly target: "interior"; readonly tier: Tier }
  | { readonly target: "exterior"; readonly tier: Tier }
  | { readonly target: "seats"; readonly count: number };

/** 買ったもの。帳簿の額 = acquisitionCost − depreciatedTotal。 */
export interface DepreciableAsset {
  readonly acquisitionCost: Yen;
  readonly depreciatedTotal: Yen;
  /** 開店した週、または改装が終わった週。工事中は null。 */
  readonly depreciationStartsAt: Week | null;
}

export interface Lease {
  readonly weeklyPayment: Yen;
  readonly originalWeeklyPayment: Yen;
  readonly startedAt: Week;
  readonly endsAt: Week;
  /** 借りなおした回数。何もしなければ自動で借りなおす（11章の4）。 */
  readonly renewals: number;
}

export interface EquipmentSlot {
  readonly tier: Tier;
  readonly holding:
    | { readonly kind: "purchased"; readonly asset: DepreciableAsset }
    | { readonly kind: "leased"; readonly lease: Lease };
}

/** 内装・外装。買うだけで、売れない。上げた分の資産を足していく（11章の1）。 */
export interface OwnedFixture {
  readonly tier: Tier;
  readonly assets: readonly DepreciableAsset[];
}

/** 席。1席ごとに買い、内装と同じく減価償却する（11章の2）。 */
export interface Seats {
  readonly count: number;
  readonly assets: readonly DepreciableAsset[];
}

// ---- 店長（3.6） ----

export interface ManagerAbilities {
  /** 運営 */
  readonly operations: Score;
  /** 接客の指導 */
  readonly coaching: Score;
  /** 人をまとめる力 */
  readonly leadership: Score;
}

export interface Manager {
  readonly id: ManagerId;
  /** 店長は会社に雇われ、店に置かれる（11章の10）。 */
  readonly companyId: CompanyId;
  readonly name: string;
  readonly abilities: ManagerAbilities;
  readonly weeklySalary: Yen;
  /** 相場。給料の幅と士気の計算に使う。 */
  readonly marketSalary: Yen;
  readonly hiredAt: Week;
  readonly weeksAsManager: number;
  /** 閉店したときなどは、店に置かれていない（null）。 */
  readonly storeId: StoreId | null;
}

export interface ManagerCandidate {
  readonly id: ManagerId;
  readonly name: string;
  readonly abilities: ManagerAbilities;
  readonly askingSalary: Yen;
  readonly availableUntil: Week;
}

// ---- 権限移譲（3.7） ----

export interface Delegation {
  readonly id: DelegationId;
  /** フェーズ2で COO などを足す。 */
  readonly delegate: { readonly kind: "manager"; readonly managerId: ManagerId };
  /** フェーズ2で会社全体などを足す。 */
  readonly scope: { readonly kind: "store"; readonly storeId: StoreId };
  readonly duties: readonly DelegatedDuty[];
  readonly policy: { readonly kind: "standard" };
}

/** フェーズ2で managerAppointment（店長の選任）などを足す。 */
export type DelegatedDuty = "staffCount" | "priceLevel";

// ---- 週ごとの記録（5章） ----

export interface StoreWeekPl {
  readonly week: Week;
  readonly customers: number;
  /** 取りこぼした客（C4）。 */
  readonly lostCustomers: number;
  readonly satisfaction: {
    readonly food: Score;
    readonly service: Score;
    readonly value: Score;
    readonly comfort: Score;
    readonly overall: Score;
  };
  readonly sales: Yen;
  readonly costOfSales: { readonly ingredients: Yen };
  /** 販売費及び一般管理費（E2）。 */
  readonly sga: {
    readonly staffWages: Yen;
    readonly managerSalary: Yen;
    readonly rent: Yen;
    readonly depreciation: Yen;
    readonly lease: Yen;
    readonly upfrontFee: Yen;
    /** 設備・内装の維持費など。 */
    readonly other: Yen;
  };
  /** 特別損失。 */
  readonly extraordinaryLosses: {
    readonly leasePenalty: Yen;
    readonly lossOnSale: Yen;
    /** 閉店のときの、内装・外装・席の帳簿の残り。 */
    readonly writeOff: Yen;
  };
}

export interface CompanyWeekCashFlow {
  readonly week: Week;
  readonly cashIn: Yen;
  readonly cashOut: Yen;
  readonly endingCash: Yen;
}
