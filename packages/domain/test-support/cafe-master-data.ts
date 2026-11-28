// テスト用のマスターデータ。値は #45 の初期案（docs/design/initial-state-and-listings.md 5章）。
// 本番のデータは packages/content の JSON に置き、adapters が検証して渡す（別の詳細設計）。
import type {
  BotPersonalityId,
  EquipmentTierDef,
  EquipmentTypeId,
  ExteriorTierDef,
  FormatId,
  InteriorTierDef,
  LocationKindDef,
  LocationKindId,
  MasterData,
  MenuCategoryId,
  MenuItemId,
  TierTable,
} from "../contracts";
import { yen } from "../shared/money";
import { recordFrom } from "../shared/record";

// テスト用。下の文字列は、このマスターデータの中だけで使う ID。

export const CAFE = "cafe" as FormatId;
export const COFFEE_MACHINE = "coffeeMachine" as EquipmentTypeId;
export const OVEN = "oven" as EquipmentTypeId;
export const STATION = "station" as LocationKindId;
export const SHOPPING_STREET = "shoppingStreet" as LocationKindId;
export const RESIDENTIAL = "residential" as LocationKindId;
export const SUBURBAN = "suburban" as LocationKindId;

function tiers<T>(a: T, b: T, c: T, d: T): TierTable<T> {
  return [a, b, c, d];
}

function equipmentTier(
  name: string,
  price: number,
  lease: number,
  capacity: number,
  upkeep: number,
): EquipmentTierDef {
  return {
    name,
    price: yen(price),
    weeklyLeasePayment: yen(lease),
    capacityPerWeek: capacity,
    weeklyUpkeep: yen(upkeep),
  };
}

function location(
  name: string,
  traffic: [number, number],
  rent: [number, number],
  fee: [number, number],
  seats: [number, number],
): LocationKindDef {
  const r = ([min, max]: [number, number]) => ({ min, max });
  return {
    name,
    footTraffic: r(traffic),
    weeklyRent: r(rent),
    upfrontFee: r(fee),
    maxSeats: r(seats),
  };
}

const interior = (
  name: string,
  price: number,
  comfort: number,
  tol: number,
  upkeep: number,
): InteriorTierDef => ({
  name,
  price: yen(price),
  comfort,
  priceTolerance: tol,
  weeklyUpkeep: yen(upkeep),
});

const exterior = (
  name: string,
  price: number,
  attraction: number,
  upkeep: number,
): ExteriorTierDef => ({
  name,
  price: yen(price),
  attraction,
  weeklyUpkeep: yen(upkeep),
});

export const cafeMasterData: MasterData = {
  rules: {
    startingCash: yen(6_000_000),
    startingFormatId: CAFE,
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
    operatingHoursPerWeek: 70,
    maxStaffCount: 12,
    morale: {
      min: 0,
      max: 100,
      initial: 60,
      cutShockPerRate: 40,
      wageBonusMax: 25,
      wageBonusScale: 0.3,
      wagePenaltyPerRate: 100,
      leadershipPerPoint: 0.1,
      approachRate: 0.25,
      dismissal: { base: 5, perWeek: 0.5, max: 25 },
    },
  },
  locationKinds: recordFrom([
    [
      STATION,
      location("駅前", [8_000, 14_000], [100_000, 160_000], [1_000_000, 1_600_000], [20, 36]),
    ],
    [
      SHOPPING_STREET,
      location("商店街", [5_000, 9_000], [70_000, 120_000], [700_000, 1_200_000], [20, 32]),
    ],
    [
      RESIDENTIAL,
      location("住宅地", [3_500, 6_000], [35_000, 60_000], [350_000, 600_000], [20, 36]),
    ],
    [
      SUBURBAN,
      location("郊外の大通り沿い", [4_000, 7_000], [50_000, 90_000], [500_000, 900_000], [30, 50]),
    ],
  ]),
  formats: recordFrom([
    [
      CAFE,
      {
        name: "カフェ",
        categories: recordFrom([
          [
            "drink" as MenuCategoryId,
            { name: "飲み物", equipmentTypeId: COFFEE_MACHINE, perCustomer: 1 },
          ],
          ["food" as MenuCategoryId, { name: "軽食", equipmentTypeId: OVEN, perCustomer: 0.5 }],
        ]),
        menu: recordFrom([
          [
            "blend" as MenuItemId,
            {
              name: "ブレンドコーヒー",
              categoryId: "drink" as MenuCategoryId,
              defaultPrice: yen(400),
              ingredientCost: yen(80),
            },
          ],
          [
            "latte" as MenuItemId,
            {
              name: "カフェラテ",
              categoryId: "drink" as MenuCategoryId,
              defaultPrice: yen(480),
              ingredientCost: yen(110),
            },
          ],
          [
            "toast" as MenuItemId,
            {
              name: "トースト",
              categoryId: "food" as MenuCategoryId,
              defaultPrice: yen(380),
              ingredientCost: yen(120),
            },
          ],
          [
            "cake" as MenuItemId,
            {
              name: "ケーキ",
              categoryId: "food" as MenuCategoryId,
              defaultPrice: yen(450),
              ingredientCost: yen(150),
            },
          ],
        ]),
        locationAffinity: recordFrom([
          [STATION, 1.2],
          [SHOPPING_STREET, 1.2],
          [RESIDENTIAL, 1],
          [SUBURBAN, 0.85],
        ]),
        traits: {
          ingredients: [],
          cookingMethods: [],
          locations: [],
          timeSlots: [],
          customerSegments: [],
          serviceStyles: [],
        },
        defaultStaffCount: 2,
        marketHourlyWage: yen(1_100),
      },
    ],
  ]),
  equipmentTypes: recordFrom([
    [
      COFFEE_MACHINE,
      {
        name: "コーヒーの機械",
        cookingMethods: [],
        tiers: tiers(
          equipmentTier("最低限", 400_000, 4_300, 1_000, 2_000),
          equipmentTier("標準", 900_000, 9_500, 1_600, 3_000),
          equipmentTier("上等", 1_800_000, 19_000, 2_400, 5_000),
          equipmentTier("最上級", 3_600_000, 38_100, 3_400, 8_000),
        ),
      },
    ],
    [
      OVEN,
      {
        name: "オーブン",
        cookingMethods: [],
        tiers: tiers(
          equipmentTier("最低限", 200_000, 2_200, 500, 1_000),
          equipmentTier("標準", 450_000, 4_800, 800, 2_000),
          equipmentTier("上等", 900_000, 9_500, 1_200, 3_000),
          equipmentTier("最上級", 1_800_000, 19_000, 1_700, 5_000),
        ),
      },
    ],
  ]),
  interiorTiers: tiers(
    interior("最低限", 600_000, 20, 0, 2_000),
    interior("標準", 1_500_000, 45, 0.05, 4_000),
    interior("上等", 3_000_000, 70, 0.1, 7_000),
    interior("最上級", 6_000_000, 90, 0.15, 12_000),
  ),
  exteriorTiers: tiers(
    exterior("最低限", 200_000, 20, 1_000),
    exterior("標準", 500_000, 45, 2_000),
    exterior("上等", 1_000_000, 70, 3_000),
    exterior("最上級", 2_000_000, 90, 5_000),
  ),
  seats: { pricePerSeat: yen(30_000), turnsPerWeekPerSeat: 40 },
  town: {
    name: "みなと市",
    width: 20,
    height: 12,
    // 街の区画（#79）。真ん中に駅、そのまわりに駅前・商店街・住宅地、端に郊外の大通り沿い
    layout: [
      "=b..rrrrrr=rrrrr..b=",
      "=b.rrrrsss=ssrrrr.b=",
      "=brrrrssss=sssrrrrb=",
      "=brrrsssee=esssrrrb=",
      "=brrrsseee=eessrrrb=",
      "=brrrsseeSSeessrrrb=",
      "=========SS=========",
      "=brrrsseee=eessrrrb=",
      "=brrrsssee=esssrrrb=",
      "=brrrrssss=sssrrrrb=",
      "=b.rrrrsss=ssrrrr.b=",
      "=b..rrrrrr=rrrrr..b=",
    ],
    legend: {
      e: { kind: "location", locationKindId: STATION },
      s: { kind: "location", locationKindId: SHOPPING_STREET },
      r: { kind: "location", locationKindId: RESIDENTIAL },
      b: { kind: "location", locationKindId: SUBURBAN },
      "=": { kind: "road" },
      S: { kind: "landmark", landmarkId: "station" },
      ".": { kind: "empty" },
    },
    landmarks: { station: { name: "みなと駅" } },
    listingsShown: 6,
    listingLifetimeWeeks: { min: 2, max: 3 },
    locationWeights: recordFrom([
      [STATION, 0.25],
      [SHOPPING_STREET, 0.3],
      [RESIDENTIAL, 0.25],
      [SUBURBAN, 0.2],
    ]),
  },
  // 店長の値は #63 の初期案（給料は #75 で見なおし）。名前は架空の、よくある姓と名の組み合わせ
  managers: {
    namePool: {
      family: [
        "佐藤",
        "鈴木",
        "高橋",
        "田中",
        "伊藤",
        "渡辺",
        "山本",
        "中村",
        "小林",
        "加藤",
        "吉田",
        "山田",
        "佐々木",
        "山口",
        "松本",
        "井上",
        "木村",
        "林",
        "清水",
        "森",
      ],
      given: [
        "花",
        "蓮",
        "葵",
        "陽向",
        "結衣",
        "湊",
        "凛",
        "蒼",
        "美咲",
        "大翔",
        "さくら",
        "悠真",
        "陽菜",
        "樹",
        "楓",
        "颯太",
        "彩",
        "健",
        "真央",
        "翼",
      ],
    },
    candidateCount: 3,
    candidateLifetimeWeeks: { min: 3, max: 5 },
    abilities: { min: 20, max: 80 },
    salaryByAbility: { base: yen(30_000), perPoint: yen(400) },
    growthPerWeek: 0.2,
    reputationBonusPerPoint: 0.2,
  },
  bots: {
    personalities: recordFrom([
      [
        "discount" as BotPersonalityId,
        {
          name: "安売り型",
          initialTier: 1,
          priceLevel: 90,
          initialReputation: 45,
          priceRange: { min: 80, max: 95 },
          priceReviewEveryWeeks: 4,
          managerPreference: "cheapest",
          sitePreference: "value",
          expansion: { maxStores: 3, minWeeksBetweenOpenings: 30, cashMultiplier: 2.5 },
          closing: { minWeeksOpen: 20, lossWeeks: 8 },
        },
      ],
      [
        "premium" as BotPersonalityId,
        {
          name: "高級型",
          initialTier: 3,
          priceLevel: 115,
          initialReputation: 55,
          priceRange: { min: 105, max: 130 },
          priceReviewEveryWeeks: 4,
          managerPreference: "best",
          sitePreference: "traffic",
          expansion: { maxStores: 3, minWeeksBetweenOpenings: 30, cashMultiplier: 2.5 },
          closing: { minWeeksOpen: 20, lossWeeks: 8 },
        },
      ],
      [
        "expansion" as BotPersonalityId,
        {
          name: "出店を急ぐ型",
          initialTier: 2,
          priceLevel: 100,
          initialReputation: 40,
          priceRange: { min: 90, max: 110 },
          priceReviewEveryWeeks: 4,
          managerPreference: "value",
          sitePreference: "value",
          expansion: { maxStores: 3, minWeeksBetweenOpenings: 30, cashMultiplier: 1.5 },
          closing: { minWeeksOpen: 20, lossWeeks: 8 },
        },
      ],
    ]),
    companies: [
      {
        name: "ひだまり珈琲",
        brandName: "ひだまり珈琲",
        formatId: CAFE,
        personalityId: "discount" as BotPersonalityId,
        initialStores: 2,
        startingCash: yen(3_000_000),
      },
      {
        name: "喫茶モリノ",
        brandName: "モリノ",
        formatId: CAFE,
        personalityId: "premium" as BotPersonalityId,
        initialStores: 1,
        startingCash: yen(5_000_000),
      },
      {
        name: "ブルームカフェ",
        brandName: "ブルームカフェ",
        formatId: CAFE,
        personalityId: "expansion" as BotPersonalityId,
        initialStores: 1,
        startingCash: yen(4_000_000),
      },
    ],
  },
  customers: {
    initialReputation: 10,
    captureRate: 0.12,
    priceElasticity: 1.5,
    newcomerShare: 0.3,
    exteriorReference: 45,
    reputationReference: 50,
    competition: { radius: 4, strength: 0.6 },
    servePerStaffHour: 7,
    moraleCapacity: { base: 0.8, perPoint: 0.004 },
    managerCapacityPerPoint: 1 / 500,
    foodByTier: [40, 55, 70, 85],
    service: { moraleWeight: 0.6, coachingWeight: 0.4, coachingWithoutManager: 40 },
    value: { atStandard: 60, perPriceRate: 100 },
    crowding: { threshold: 0.9, penaltyPerRate: 150 },
    reputation: { riseRate: 0.08, fallRate: 0.2 },
  },
  traitTags: {},
  plBenchmarks: {
    ingredients: { target: 0.3, caution: 0.35 },
    staff: { target: 0.3, caution: 0.4 },
    rent: { target: 0.1, caution: 0.15 },
  },
  delegate: {
    addStaffLostRate: 0.05,
    removeStaffSlack: 1.0,
    priceReviewEveryWeeks: 2,
    raisePriceLostRate: 0.1,
  },
};
