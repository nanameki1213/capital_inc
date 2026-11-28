// 出店の画面（docs/design/presenters.md 5章、#46）。
import {
  equipmentTypesOf,
  type GameState,
  lookup,
  type MasterData,
  openingCost,
  type PropertyId,
  type StoreOpeningPlan,
  type Tier,
} from "@capital-inc/domain";
import { playerCompany } from "./common";
import { yenShort } from "./format";
import { type MapLot, presentMap } from "./map";
import { TEXTS } from "./texts";

export interface TierOption {
  readonly tier: Tier;
  readonly name: string;
  readonly price: string;
  readonly weeklyLease: string | null;
  readonly effect: string;
}

export interface OpeningPlanView {
  readonly property: MapLot;
  readonly brandId: string;
  readonly equipment: readonly {
    readonly typeId: string;
    readonly name: string;
    readonly tiers: readonly TierOption[];
  }[];
  readonly interior: readonly TierOption[];
  readonly exterior: readonly TierOption[];
  readonly seats: { readonly max: number; readonly pricePerSeat: string };
  readonly cash: string;
}

export interface OpeningCostView {
  readonly upfrontFee: string;
  readonly construction: string;
  readonly total: string;
  readonly weeklyLease: string;
  readonly affordable: boolean;
  readonly shortfall: string | null;
}

const TIERS: readonly Tier[] = [1, 2, 3, 4];

export function presentOpeningPlan(
  state: GameState,
  content: MasterData,
  propertyId: PropertyId,
): OpeningPlanView {
  const property = presentMap(state, content).lots.find((l) => l.propertyId === propertyId);
  if (property === undefined) throw new Error(`物件がない: ${propertyId}`);
  const company = playerCompany(state);
  const brandId = company.brandIds[0];
  const brand = brandId === undefined ? undefined : lookup(state.brands, brandId);
  const format = brand === undefined ? undefined : lookup(content.formats, brand.formatId);
  if (brand === undefined || format === undefined) throw new Error("業態がない");
  return {
    property,
    brandId: brand.id,
    equipment: equipmentTypesOf(format).map((typeId) => {
      const def = lookup(content.equipmentTypes, typeId);
      return {
        typeId,
        name: def?.name ?? typeId,
        tiers: TIERS.map((tier) => {
          const t = def?.tiers[tier - 1];
          return {
            tier,
            name: t?.name ?? "",
            price: yenShort(t?.price ?? 0),
            weeklyLease: t === undefined ? null : yenShort(t.weeklyLeasePayment),
            effect: TEXTS.equipmentEffect(t?.capacityPerWeek ?? 0),
          };
        }),
      };
    }),
    interior: content.interiorTiers.map((t, i) => ({
      tier: TIERS[i] ?? 1,
      name: t.name,
      price: yenShort(t.price),
      weeklyLease: null,
      effect: TEXTS.interiorEffect(t.comfort),
    })),
    exterior: content.exteriorTiers.map((t, i) => ({
      tier: TIERS[i] ?? 1,
      name: t.name,
      price: yenShort(t.price),
      weeklyLease: null,
      effect: TEXTS.exteriorEffect(t.attraction),
    })),
    seats: {
      max: property.listing?.maxSeats ?? 0,
      pricePerSeat: yenShort(content.seats.pricePerSeat),
    },
    cash: yenShort(company.cash),
  };
}

/** 選んだ組み合わせのお金。選ぶたびに呼ぶ（domain の openingCost を使う）。 */
export function presentOpeningCost(
  state: GameState,
  content: MasterData,
  plan: StoreOpeningPlan,
): OpeningCostView {
  const property = lookup(state.properties, plan.propertyId);
  if (property === undefined) throw new Error(`物件がない: ${plan.propertyId}`);
  const cost = openingCost(plan, property, content);
  const cash = playerCompany(state).cash;
  const affordable = cash >= cost.total;
  return {
    upfrontFee: yenShort(cost.upfrontFee),
    construction: yenShort(cost.construction),
    total: yenShort(cost.total),
    weeklyLease: yenShort(cost.weeklyLease),
    affordable,
    shortfall: affordable ? null : TEXTS.shortfall(yenShort(cost.total - cash)),
  };
}
