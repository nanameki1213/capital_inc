// 店の詳細と調整（docs/design/presenters.md 5章、#61、#63、#64）。
import {
  baseDemand,
  capacityOf,
  type GameState,
  lookup,
  type MasterData,
  netProfit,
  perCustomer,
  type Store,
  type StoreId,
  valuesOf,
} from "@capital-inc/domain";
import { formatOf, locationNameOf, propertyOf, storeName, storeOf } from "./common";
import { weeksLeft, yenShort } from "./format";
import { TEXTS } from "./texts";

type Direction = "up" | "down";
interface PriceHint {
  readonly customers: Direction;
  readonly perCustomer: Direction;
}

export interface StoreDetailView {
  readonly storeId: string;
  readonly name: string;
  readonly locationName: string;
  readonly status: { readonly kind: Store["status"]["kind"]; readonly text: string };
  readonly reputation: number;
  readonly morale: number;
  readonly price: {
    readonly level: number;
    readonly options: readonly number[];
    readonly delegated: boolean;
    readonly hintUp: PriceHint | null;
    readonly hintDown: PriceHint | null;
  };
  readonly staff: {
    readonly count: number;
    readonly min: number;
    readonly max: number;
    readonly delegated: boolean;
    readonly hourlyWage: string;
    readonly hourlyWageValue: number;
    readonly wageMin: number;
    readonly wageMax: number;
    readonly marketWage: string;
  };
  readonly capacity: {
    readonly seats: number;
    readonly equipment: number;
    readonly staff: number;
    readonly bottleneck: "seats" | "equipment" | "staff";
    readonly text: string;
  } | null;
  readonly lastWeek: {
    readonly customers: number;
    readonly lostCustomers: number;
    readonly sales: string;
    readonly netProfit: string;
  } | null;
  readonly investments: readonly {
    readonly target: string;
    readonly name: string;
    readonly tier: number;
    readonly financing: "purchase" | "lease" | null;
  }[];
  readonly manager: null | {
    readonly id: string;
    readonly name: string;
    readonly abilities: readonly { readonly label: string; readonly value: number }[];
    readonly weeklySalary: string;
    readonly weeksAsManager: number;
  };
  readonly canDelegate: boolean;
}

/** 価格を1刻み動かしたときの、客数と1人あたりのもうけの向き（C9：数字は見せない）。 */
function priceHint(
  state: GameState,
  content: MasterData,
  store: Store,
  to: number,
): PriceHint | null {
  const { min, max } = content.rules.priceLevel;
  if (to < min || to > max) return null;
  const property = propertyOf(state, store);
  const format = formatOf(state, content, store);
  const moved = { ...store, priceLevel: to };
  const margin = (s: Store) => {
    const u = perCustomer(s, format);
    return u.spend - u.ingredientCost;
  };
  return {
    customers:
      baseDemand(moved, property, format, content) > baseDemand(store, property, format, content)
        ? "up"
        : "down",
    perCustomer: margin(moved) > margin(store) ? "up" : "down",
  };
}

function statusText(state: GameState, store: Store): string {
  switch (store.status.kind) {
    case "constructing":
      return TEXTS.status.constructing(weeksLeft(store.status.completesAt - state.week));
    case "open":
      return TEXTS.status.open;
    case "renovating":
      return TEXTS.status.renovating(weeksLeft(store.status.completesAt - state.week));
    case "closed":
      return TEXTS.status.closed;
  }
}

export function presentStoreDetail(
  state: GameState,
  content: MasterData,
  storeId: StoreId,
): StoreDetailView {
  const store = storeOf(state, storeId);
  const format = formatOf(state, content, store);
  const property = propertyOf(state, store);
  const { rules } = content;
  const delegation = valuesOf(state.delegations).find((d) => d.scope.storeId === store.id);
  const step = rules.priceLevel.step;
  const options: number[] = [];
  for (let p = rules.priceLevel.min; p <= rules.priceLevel.max; p += step) options.push(p);

  const open = store.status.kind === "open";
  const cap = open ? capacityOf(store, state, format, content) : null;
  const bottleneck =
    cap === null
      ? null
      : cap.seats <= cap.equipment && cap.seats <= cap.staff
        ? "seats"
        : cap.equipment <= cap.staff
          ? "equipment"
          : "staff";
  const last = store.plHistory.at(-1);
  const manager = store.managerId === null ? undefined : lookup(state.managers, store.managerId);
  const market = format.marketHourlyWage;

  return {
    storeId: store.id,
    name: storeName(state, content, store),
    locationName: locationNameOf(property, content),
    status: { kind: store.status.kind, text: statusText(state, store) },
    reputation: Math.round(store.reputation),
    morale: Math.round(store.morale),
    price: {
      level: store.priceLevel,
      options,
      delegated: delegation?.duties.includes("priceLevel") ?? false,
      hintUp: open ? priceHint(state, content, store, store.priceLevel + step) : null,
      hintDown: open ? priceHint(state, content, store, store.priceLevel - step) : null,
    },
    staff: {
      count: store.staff.count,
      min: 1,
      max: rules.maxStaffCount,
      delegated: delegation?.duties.includes("staffCount") ?? false,
      hourlyWage: yenShort(store.staff.hourlyWage),
      hourlyWageValue: store.staff.hourlyWage,
      wageMin: Math.ceil(market * rules.wageRangeRate.min),
      wageMax: Math.floor(market * rules.wageRangeRate.max),
      marketWage: yenShort(market),
    },
    capacity:
      cap === null || bottleneck === null
        ? null
        : {
            seats: Math.floor(cap.seats),
            equipment: Math.floor(cap.equipment),
            staff: Math.floor(cap.staff),
            bottleneck,
            // 先週入れなかった客がいなければ、まだ詰まっていない
            text:
              last !== undefined && last.lostCustomers > 0
                ? TEXTS.bottleneck[bottleneck]
                : TEXTS.roomLeft[bottleneck],
          },
    lastWeek:
      last === undefined
        ? null
        : {
            customers: last.customers,
            lostCustomers: last.lostCustomers,
            sales: yenShort(last.sales),
            netProfit: yenShort(netProfit(last)),
          },
    investments: [
      ...Object.entries(store.equipment).map(([typeId, slot]) => ({
        target: typeId,
        name: lookup(content.equipmentTypes, typeId as never)?.name ?? typeId, // キーは設備の ID
        tier: slot.tier,
        financing: slot.holding.kind === "purchased" ? ("purchase" as const) : ("lease" as const),
      })),
      {
        target: "interior",
        name: TEXTS.investments.interior,
        tier: store.interior.tier,
        financing: "purchase" as const,
      },
      {
        target: "exterior",
        name: TEXTS.investments.exterior,
        tier: store.exterior.tier,
        financing: "purchase" as const,
      },
      { target: "seats", name: TEXTS.investments.seats, tier: store.seats.count, financing: null },
    ],
    manager:
      manager === undefined
        ? null
        : {
            id: manager.id,
            name: manager.name,
            abilities: [
              {
                label: TEXTS.abilities.operations,
                value: Math.round(manager.abilities.operations),
              },
              { label: TEXTS.abilities.coaching, value: Math.round(manager.abilities.coaching) },
              {
                label: TEXTS.abilities.leadership,
                value: Math.round(manager.abilities.leadership),
              },
            ],
            weeklySalary: yenShort(manager.weeklySalary),
            weeksAsManager: manager.weeksAsManager,
          },
    canDelegate: open && manager !== undefined,
  };
}
