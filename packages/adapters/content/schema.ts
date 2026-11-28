// マスターデータの JSON 1ファイルずつのスキーマ（docs/design/content-and-validation.md 3章）。
// 検証したあと、ID をブランド型に、お金を Yen に変える。余分な欄はエラーにする（書き間違いに気づくため）。
import {
  type BotPersonalityId,
  type EquipmentTypeId,
  type FormatId,
  type LocationKindId,
  type MenuCategoryId,
  type MenuItemId,
  type TraitTagId,
  yen,
} from "@capital-inc/domain";
import { z } from "zod";

// ---- 小さな部品 ----

/** ID。JSON ではただの文字列。ブランド型に変える。 */
const id = <T extends string>() =>
  z
    .string()
    .min(1)
    .transform((s) => s as T); // 空でない文字列を、その ID として扱う
const name = z.string().min(1, "名前が空です");
const yenSchema = z
  .int()
  .min(0, "お金は0以上の整数です")
  .transform((n) => yen(n));
const rate = z.number().min(0, "割合は0以上です").max(1, "割合は1以下です");
const nonNegative = z.number().min(0);
const positiveInt = z.int().min(1);
const nonNegativeInt = z.int().min(0);
const score = z.number().min(0).max(100);
const tier = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);
const range = z
  .strictObject({ min: z.number(), max: z.number() })
  .refine((r) => r.min <= r.max, "min は max 以下です");
const intRange = z
  .strictObject({ min: z.int(), max: z.int() })
  .refine((r) => r.min <= r.max, "min は max 以下です");

/** ID をキーにした Record。キーをブランド型に変える。 */
const recordOf = <K extends string, V extends z.ZodType>(value: V) =>
  z.record(z.string().min(1), value).transform((r) => r as Record<K, z.output<V>>); // キーは空でない文字列なので、その ID として扱う

/** ちょうど4段階。上の段階ほど値段が高い。 */
const fourTiers = <T extends z.ZodType<{ price: number }>>(tierSchema: T) =>
  z
    .tuple([tierSchema, tierSchema, tierSchema, tierSchema])
    .refine(
      (t) => [1, 2, 3].every((i) => (t[i]?.price ?? 0) > (t[i - 1]?.price ?? 0)),
      "上の段階ほど値段を高くしてください",
    );

// ---- ファイルごとのスキーマ ----

export const rulesSchema = z.strictObject({
  startingCash: yenSchema,
  startingFormatId: id<FormatId>(),
  constructionWeeks: positiveInt,
  renovationWeeks: positiveInt,
  depreciationWeeks: positiveInt,
  residualRate: rate,
  leaseWeeks: positiveInt,
  leaseEarlyTerminationPenaltyRate: rate,
  leaseRenewalRate: rate,
  upgradePremiumRate: nonNegative,
  graceWeeks: positiveInt,
  priceLevel: z
    .strictObject({ min: positiveInt, max: positiveInt, step: positiveInt, default: positiveInt })
    .refine((p) => p.min <= p.default && p.default <= p.max, "min ≤ default ≤ max にしてください")
    .refine(
      (p) => (p.default - p.min) % p.step === 0,
      "default − min が step の倍数になっていません",
    ),
  wageRangeRate: range.refine((r) => r.min > 0, "時給の幅は0より大きくしてください"),
  randomSpread: z.number().min(0).lt(1),
  operatingHoursPerWeek: positiveInt,
  maxStaffCount: positiveInt,
  morale: z.strictObject({
    min: z.number(),
    max: z.number(),
    initial: z.number(),
    cutShockPerRate: nonNegative,
    wageBonusMax: nonNegative,
    wageBonusScale: z.number().positive(),
    wagePenaltyPerRate: nonNegative,
    leadershipPerPoint: nonNegative,
    approachRate: rate,
    dismissal: z.strictObject({ base: nonNegative, perWeek: nonNegative, max: nonNegative }),
  }),
});

const locationKindSchema = z.strictObject({
  name,
  footTraffic: range,
  weeklyRent: range,
  upfrontFee: range,
  maxSeats: intRange,
});
export const locationsSchema = recordOf<LocationKindId, typeof locationKindSchema>(
  locationKindSchema,
);

const categorySchema = z.strictObject({
  name,
  equipmentTypeId: id<EquipmentTypeId>(),
  perCustomer: z.number().positive(),
});
const menuItemSchema = z.strictObject({
  name,
  categoryId: id<MenuCategoryId>(),
  defaultPrice: yenSchema,
  ingredientCost: yenSchema,
});

export const formatSchema = z.strictObject({
  name,
  categories: recordOf<MenuCategoryId, typeof categorySchema>(categorySchema),
  menu: recordOf<MenuItemId, typeof menuItemSchema>(menuItemSchema),
  locationAffinity: recordOf<LocationKindId, z.ZodNumber>(z.number().positive()),
  traits: z.strictObject({
    ingredients: z.array(id<TraitTagId>()),
    cookingMethods: z.array(id<TraitTagId>()),
    locations: z.array(id<LocationKindId>()),
    timeSlots: z.array(id<TraitTagId>()),
    customerSegments: z.array(id<TraitTagId>()),
    serviceStyles: z.array(id<TraitTagId>()),
  }),
  defaultStaffCount: positiveInt,
  marketHourlyWage: yenSchema,
});

const equipmentTypeSchema = z.strictObject({
  name,
  cookingMethods: z.array(id<TraitTagId>()),
  tiers: fourTiers(
    z.strictObject({
      name,
      price: yenSchema,
      weeklyLeasePayment: yenSchema,
      capacityPerWeek: z.number().positive(),
      weeklyUpkeep: yenSchema,
    }),
  ),
});
export const equipmentSchema = recordOf<EquipmentTypeId, typeof equipmentTypeSchema>(
  equipmentTypeSchema,
);

export const fixturesSchema = z.strictObject({
  interiorTiers: fourTiers(
    z.strictObject({
      name,
      price: yenSchema,
      comfort: score,
      priceTolerance: nonNegative,
      weeklyUpkeep: yenSchema,
    }),
  ),
  exteriorTiers: fourTiers(
    z.strictObject({ name, price: yenSchema, attraction: nonNegative, weeklyUpkeep: yenSchema }),
  ),
  seats: z.strictObject({ pricePerSeat: yenSchema, turnsPerWeekPerSeat: z.number().positive() }),
});

const townCellSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("location"), locationKindId: id<LocationKindId>() }),
  z.strictObject({ kind: z.literal("road") }),
  z.strictObject({ kind: z.literal("landmark"), landmarkId: z.string().min(1) }),
  z.strictObject({ kind: z.literal("empty") }),
]);

export const townSchema = z.strictObject({
  name,
  width: positiveInt,
  height: positiveInt,
  layout: z.array(z.string()),
  legend: z.record(z.string().length(1, "記号は1文字にしてください"), townCellSchema),
  landmarks: z.record(z.string().min(1), z.strictObject({ name })),
  listingsShown: positiveInt,
  listingLifetimeWeeks: intRange,
  locationWeights: recordOf<LocationKindId, z.ZodNumber>(nonNegative),
});

export const managersSchema = z.strictObject({
  namePool: z.strictObject({ family: z.array(name).min(1), given: z.array(name).min(1) }),
  candidateCount: positiveInt,
  candidateLifetimeWeeks: intRange,
  abilities: range,
  salaryByAbility: z.strictObject({ base: yenSchema, perPoint: yenSchema }),
  growthPerWeek: nonNegative,
  reputationBonusPerPoint: nonNegative,
});

const botPersonalitySchema = z.strictObject({
  name,
  initialTier: tier,
  priceLevel: positiveInt,
  initialReputation: score,
  priceRange: range,
  priceReviewEveryWeeks: positiveInt,
  managerPreference: z.enum(["cheapest", "best", "value"]),
  sitePreference: z.enum(["traffic", "value"]),
  expansion: z.strictObject({
    maxStores: positiveInt,
    minWeeksBetweenOpenings: nonNegativeInt,
    cashMultiplier: z.number().positive(),
  }),
  closing: z.strictObject({ minWeeksOpen: nonNegativeInt, lossWeeks: positiveInt }),
});
export const botsSchema = z.strictObject({
  personalities: recordOf<BotPersonalityId, typeof botPersonalitySchema>(botPersonalitySchema),
  companies: z.array(
    z.strictObject({
      name,
      brandName: name,
      formatId: id<FormatId>(),
      personalityId: id<BotPersonalityId>(),
      initialStores: nonNegativeInt,
      startingCash: yenSchema,
    }),
  ),
});

export const customersSchema = z.strictObject({
  initialReputation: score,
  captureRate: rate,
  priceElasticity: nonNegative,
  newcomerShare: rate,
  exteriorReference: z.number().positive(),
  reputationReference: z.number().positive(),
  competition: z.strictObject({ radius: z.number().positive(), strength: nonNegative }),
  servePerStaffHour: z.number().positive(),
  moraleCapacity: z.strictObject({ base: nonNegative, perPoint: nonNegative }),
  managerCapacityPerPoint: nonNegative,
  foodByTier: z.tuple([score, score, score, score]),
  service: z.strictObject({
    moraleWeight: nonNegative,
    coachingWeight: nonNegative,
    coachingWithoutManager: score,
  }),
  value: z.strictObject({ atStandard: score, perPriceRate: nonNegative }),
  crowding: z.strictObject({ threshold: rate, penaltyPerRate: nonNegative }),
  reputation: z.strictObject({ riseRate: rate, fallRate: rate }),
});

export const delegateSchema = z.strictObject({
  addStaffLostRate: nonNegative,
  removeStaffSlack: nonNegative,
  priceReviewEveryWeeks: positiveInt,
  raisePriceLostRate: nonNegative,
});

const benchmarkSchema = z
  .strictObject({ target: rate, caution: rate })
  .refine((b) => b.target <= b.caution, "target は caution 以下です");
export const plBenchmarksSchema = z.strictObject({
  ingredients: benchmarkSchema,
  staff: benchmarkSchema,
  rent: benchmarkSchema,
});

const traitTagSchema = z.strictObject({ name });
export const traitTagsSchema = recordOf<TraitTagId, typeof traitTagSchema>(traitTagSchema);
