// 出店の操作（docs/design/store-opening.md）。
import type {
  BrandId,
  CompanyId,
  EquipmentSlot,
  EquipmentTypeId,
  Financing,
  GameEvent,
  GameState,
  MasterData,
  Property,
  PropertyId,
  Store,
  StoreId,
  Tier,
} from "../contracts";
import { takeIdSeq } from "../shared/id";
import { addYen, subYen, type Yen, yen, ZERO_YEN } from "../shared/money";
import { entriesOf, keysOf, lookup } from "../shared/record";
import { addWeeks } from "../shared/week";
import { equipmentTypesOf, purchasedAsset, tierIndex } from "./assets";

export interface StoreOpeningPlan {
  readonly companyId: CompanyId;
  readonly propertyId: PropertyId;
  readonly brandId: BrandId;
  readonly equipment: Readonly<
    Record<EquipmentTypeId, { readonly tier: Tier; readonly financing: Financing }>
  >;
  readonly interiorTier: Tier;
  readonly exteriorTier: Tier;
  readonly seats: number;
}

export interface OpeningCost {
  /** 前金（費用になる）。 */
  readonly upfrontFee: Yen;
  /** 工事代：買う設備 + 内装 + 外装 + 席（資産になる）。 */
  readonly construction: Yen;
  /** 出店するときに要る現金。 */
  readonly total: Yen;
  /** 参考：開店してからの週のリース料。 */
  readonly weeklyLease: Yen;
}

export type StoreOpeningError =
  | { readonly kind: "notFound"; readonly id: string }
  | { readonly kind: "bankrupt" }
  | { readonly kind: "propertyUnavailable" }
  | { readonly kind: "outOfRange"; readonly field: "equipment" | "seats" }
  | { readonly kind: "insufficientCash"; readonly required: Yen; readonly available: Yen };

export type StoreOpeningResult =
  | { readonly ok: true; readonly state: GameState; readonly events: readonly GameEvent[] }
  | { readonly ok: false; readonly error: StoreOpeningError };

function equipmentTier(content: MasterData, typeId: EquipmentTypeId, tier: Tier) {
  const def = content.equipmentTypes[typeId];
  if (def === undefined) throw new Error(`マスターデータに設備がない: ${typeId}`);
  return def.tiers[tierIndex(tier)];
}

/** 出店にかかるお金。画面で「あといくら」を見せるためにも使う（設計 3章）。 */
export function openingCost(
  plan: StoreOpeningPlan,
  property: Property,
  content: MasterData,
): OpeningCost {
  let purchased = ZERO_YEN;
  let weeklyLease = ZERO_YEN;
  for (const [typeId, choice] of entriesOf(plan.equipment)) {
    const tier = equipmentTier(content, typeId, choice.tier);
    if (choice.financing === "purchase") purchased = addYen(purchased, tier.price);
    else weeklyLease = addYen(weeklyLease, tier.weeklyLeasePayment);
  }
  const construction = addYen(
    purchased,
    content.interiorTiers[tierIndex(plan.interiorTier)].price,
    content.exteriorTiers[tierIndex(plan.exteriorTier)].price,
    yen(plan.seats * content.seats.pricePerSeat),
  );
  return {
    upfrontFee: property.upfrontFee,
    construction,
    total: addYen(property.upfrontFee, construction),
    weeklyLease,
  };
}

function sameKeys(a: readonly string[], b: readonly string[]): boolean {
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.length === sb.length && sa.every((k, i) => k === sb[i]);
}

/** 出店を決め、工事を始める（設計 2章〜4章）。 */
export function startStoreConstruction(
  state: GameState,
  plan: StoreOpeningPlan,
  content: MasterData,
): StoreOpeningResult {
  const fail = (error: StoreOpeningError): StoreOpeningResult => ({ ok: false, error });

  // 1〜3：会社、倒産、業態
  const company = lookup(state.companies, plan.companyId);
  if (company === undefined) return fail({ kind: "notFound", id: plan.companyId });
  if (company.solvency.kind === "bankrupt") return fail({ kind: "bankrupt" });
  const brand = lookup(state.brands, plan.brandId);
  if (brand === undefined || brand.companyId !== company.id) {
    return fail({ kind: "notFound", id: plan.brandId });
  }
  const format = content.formats[brand.formatId];
  if (format === undefined) throw new Error(`マスターデータに業態がない: ${brand.formatId}`);

  // 4：物件
  const property = lookup(state.properties, plan.propertyId);
  if (property === undefined) return fail({ kind: "notFound", id: plan.propertyId });
  if (property.listing.kind !== "available" || property.listing.expiresAt <= state.week) {
    return fail({ kind: "propertyUnavailable" });
  }

  // 5、6：設備の種類、席
  if (!sameKeys(keysOf(plan.equipment), equipmentTypesOf(format))) {
    return fail({ kind: "outOfRange", field: "equipment" });
  }
  if (!Number.isInteger(plan.seats) || plan.seats < 1 || plan.seats > property.maxSeats) {
    return fail({ kind: "outOfRange", field: "seats" });
  }

  // 7：現金
  const cost = openingCost(plan, property, content);
  if (company.cash < cost.total) {
    return fail({ kind: "insufficientCash", required: cost.total, available: company.cash });
  }

  const { rules } = content;
  const opensAt = addWeeks(state.week, rules.constructionWeeks);
  const taken = takeIdSeq(state, "store");
  const storeId = taken.id as StoreId; // 通し番号から作った、新しい店の ID

  const equipment: Partial<Record<EquipmentTypeId, EquipmentSlot>> = {};
  for (const [typeId, choice] of entriesOf(plan.equipment)) {
    const tier = equipmentTier(content, typeId, choice.tier);
    equipment[typeId] = {
      tier: choice.tier,
      holding:
        choice.financing === "purchase"
          ? { kind: "purchased", asset: purchasedAsset(tier.price, null) }
          : {
              // リースは開店した週から払いはじめる（工事中の費用は家賃だけ：2026-11-17）
              kind: "leased",
              lease: {
                weeklyPayment: tier.weeklyLeasePayment,
                originalWeeklyPayment: tier.weeklyLeasePayment,
                startedAt: opensAt,
                endsAt: addWeeks(opensAt, rules.leaseWeeks),
                renewals: 0,
              },
            },
    };
  }

  const store: Store = {
    id: storeId,
    companyId: company.id,
    brandId: brand.id,
    propertyId: property.id,
    status: { kind: "constructing", completesAt: opensAt },
    openedAt: null,
    // 業態のすべての種類がそろっていることは、5 で確かめた
    equipment: equipment as Record<EquipmentTypeId, EquipmentSlot>,
    interior: {
      tier: plan.interiorTier,
      assets: [purchasedAsset(content.interiorTiers[tierIndex(plan.interiorTier)].price, null)],
    },
    exterior: {
      tier: plan.exteriorTier,
      assets: [purchasedAsset(content.exteriorTiers[tierIndex(plan.exteriorTier)].price, null)],
    },
    seats: {
      count: plan.seats,
      assets: [purchasedAsset(yen(plan.seats * content.seats.pricePerSeat), null)],
    },
    priceLevel: rules.priceLevel.default,
    // 店員は開店の週に入る（#17）
    staff: { count: 0, hourlyWage: ZERO_YEN },
    morale: rules.morale.initial,
    reputation: content.customers.initialReputation,
    managerId: null,
    plHistory: [],
  };

  return {
    ok: true,
    state: {
      ...state,
      nextIdSeq: taken.nextIdSeq,
      companies: {
        ...state.companies,
        [company.id]: { ...company, cash: subYen(company.cash, cost.total) },
      },
      stores: { ...state.stores, [storeId]: store },
      properties: {
        ...state.properties,
        [property.id]: { ...property, listing: { kind: "occupied", storeId } },
      },
    },
    events: [
      { type: "storeConstructionStarted", week: state.week, storeId, companyId: company.id },
    ],
  };
}
