// テスト用の最小の状態とマスターデータ。ゲームの数字としての意味はない。
import {
  week,
  yen,
  type GameState,
  type FormatId,
  type HoldingId,
  type MasterData,
  type Range,
  type TierTable,
} from "@capital-inc/domain";

const range: Range = { min: 0, max: 0 };

function fourTiers<T>(tier: T): TierTable<T> {
  return [tier, tier, tier, tier];
}

export const emptyContent: MasterData = {
  rules: {
    startingCash: yen(0),
    startingFormatId: "format-0" as FormatId, // テスト用。業態の中身は持たない
    constructionWeeks: 3,
    renovationWeeks: 2,
    depreciationWeeks: 104,
    residualRate: 0.1,
    leaseWeeks: 104,
    leaseEarlyTerminationPenaltyRate: 0.1,
    leaseRenewalRate: 0.2,
    upgradePremiumRate: 0.1,
    graceWeeks: 4,
    priceLevel: { min: 80, max: 130, step: 5, default: 100 },
    wageRangeRate: { min: 0.8, max: 2 },
    randomSpread: 0.05,
    operatingHoursPerWeek: 0,
    maxStaffCount: 0,
    morale: {
      min: 0,
      max: 100,
      initial: 50,
      cutShockPerRate: 0,
      wageBonusMax: 0,
      wageBonusScale: 1,
      wagePenaltyPerRate: 0,
      leadershipPerPoint: 0,
      approachRate: 0,
      dismissal: { base: 0, perWeek: 0, max: 0 },
    },
  },
  locationKinds: {},
  formats: {},
  equipmentTypes: {},
  interiorTiers: fourTiers({
    name: "",
    price: yen(0),
    comfort: 0,
    priceTolerance: 0,
    weeklyUpkeep: yen(0),
  }),
  exteriorTiers: fourTiers({
    name: "",
    price: yen(0),
    attraction: 0,
    weeklyUpkeep: yen(0),
  }),
  seats: { pricePerSeat: yen(0), turnsPerWeekPerSeat: 0 },
  town: {
    name: "",
    width: 0,
    height: 0,
    layout: [],
    legend: {},
    landmarks: {},
    listingsShown: 0,
    listingLifetimeWeeks: range,
    locationWeights: {},
  },
  managers: {
    namePool: { family: [], given: [] },
    candidateCount: 0,
    candidateLifetimeWeeks: range,
    abilities: range,
    salaryByAbility: { base: yen(0), perPoint: yen(0) },
    growthPerWeek: 0,
    reputationBonusPerPoint: 0,
  },
  bots: { personalities: {}, companies: [] },
  customers: {
    initialReputation: 0,
    captureRate: 0,
    priceElasticity: 0,
    newcomerShare: 0,
    exteriorReference: 1,
    reputationReference: 1,
    competition: { radius: 1, strength: 0 },
    servePerStaffHour: 0,
    moraleCapacity: { base: 0, perPoint: 0 },
    managerCapacityPerPoint: 0,
    foodByTier: fourTiers(0),
    service: { moraleWeight: 0, coachingWeight: 0, coachingWithoutManager: 0 },
    value: { atStandard: 0, perPriceRate: 0 },
    crowding: { threshold: 1, penaltyPerRate: 0 },
    reputation: { riseRate: 0, fallRate: 0 },
  },
  traitTags: {},
  plBenchmarks: {
    ingredients: { target: 1, caution: 1 },
    staff: { target: 1, caution: 1 },
    rent: { target: 1, caution: 1 },
  },
  delegate: {
    addStaffLostRate: 0,
    removeStaffSlack: 0,
    priceReviewEveryWeeks: 1,
    raisePriceLostRate: 0,
  },
};

export function emptyState(seed = 42): GameState {
  return {
    saveVersion: 1,
    seed,
    week: week(0),
    nextIdSeq: 1,
    playerHoldingId: "holding-0" as HoldingId, // テスト用。ホールディングスの中身は持たない
    holdings: {},
    companies: {},
    brands: {},
    stores: {},
    managers: {},
    delegations: {},
    towns: {},
    properties: {},
  };
}
