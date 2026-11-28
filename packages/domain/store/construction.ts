// 出店の工事の進み方（docs/design/store-construction.md）。
import type {
  DepreciableAsset,
  EquipmentSlot,
  GameEvent,
  GameState,
  MasterData,
  Property,
  Store,
  StoreWeekPl,
  SystemOutput,
  TickContext,
} from "../contracts";
import { ZERO_YEN } from "../shared/money";
import { entriesOf, lookup, recordFrom } from "../shared/record";
import { addWeeks, type Week } from "../shared/week";

const NO_SATISFACTION = { food: 0, service: 0, value: 0, comfort: 0, overall: 0 } as const;

/** 工事を始めた週。工事中の店と、工事を終えて開店した店で出せる。bot の最初の店のように工事のない店は null。 */
export function constructionStartedAt(store: Store, content: MasterData): Week | null {
  const weeks = content.rules.constructionWeeks;
  if (store.status.kind === "constructing") return addWeeks(store.status.completesAt, -weeks);
  if (store.openedAt !== null && store.openedAt >= weeks) return addWeeks(store.openedAt, -weeks);
  return null;
}

/** 工事中の週の店舗損益計算書（売上 0、家賃、始めた週だけ前金）（設計 4章）。 */
export function constructionWeekPl(
  store: Store,
  property: Property,
  week: Week,
  content: MasterData,
): StoreWeekPl {
  const isStartWeek = constructionStartedAt(store, content) === week;
  return {
    week,
    customers: 0,
    lostCustomers: 0,
    satisfaction: NO_SATISFACTION,
    sales: ZERO_YEN,
    costOfSales: { ingredients: ZERO_YEN },
    sga: {
      staffWages: ZERO_YEN,
      managerSalary: ZERO_YEN,
      rent: property.weeklyRent,
      depreciation: ZERO_YEN,
      lease: ZERO_YEN,
      upfrontFee: isStartWeek ? property.upfrontFee : ZERO_YEN,
      other: ZERO_YEN,
    },
    extraordinaryLosses: { leasePenalty: ZERO_YEN, lossOnSale: ZERO_YEN, writeOff: ZERO_YEN },
  };
}

function startDepreciation(asset: DepreciableAsset, at: Week): DepreciableAsset {
  return asset.depreciationStartsAt === null ? { ...asset, depreciationStartsAt: at } : asset;
}

/**
 * 工事中の店の、その週の店舗損益計算書を書き、工事の最後の週なら計算の終わりに開店させる（設計 2章）。
 * 計算の順番が「客の来店 → 売上と費用」なので、開店をその週の始めにすると開店の週に客が来ないため。
 */
export function progressConstruction(state: GameState, ctx: TickContext): SystemOutput {
  const { content } = ctx;
  const nextWeek = addWeeks(state.week, 1);
  const events: GameEvent[] = [];
  const stores = entriesOf(state.stores)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, store]): [typeof id, Store] => {
      if (store.status.kind !== "constructing") return [id, store];
      const property = lookup(state.properties, store.propertyId);
      if (property === undefined) throw new Error(`店の物件がない: ${store.propertyId}`);
      const brand = lookup(state.brands, store.brandId);
      const format = brand === undefined ? undefined : lookup(content.formats, brand.formatId);
      if (format === undefined) throw new Error(`店の業態がない: ${store.brandId}`);

      const withPl: Store = {
        ...store,
        plHistory: [...store.plHistory, constructionWeekPl(store, property, state.week, content)],
      };
      if (store.status.completesAt > nextWeek) return [id, withPl];

      // 開店させる（設計 3章）。店員はデフォルトの人数と相場の時給。買ったものの減価償却はこの週から
      const openedAt = store.status.completesAt;
      const equipment = recordFrom(
        entriesOf(withPl.equipment).map(([typeId, slot]): [typeof typeId, EquipmentSlot] => [
          typeId,
          slot.holding.kind === "purchased"
            ? {
                ...slot,
                holding: {
                  kind: "purchased",
                  asset: startDepreciation(slot.holding.asset, openedAt),
                },
              }
            : slot,
        ]),
      );
      const start = (assets: readonly DepreciableAsset[]) =>
        assets.map((a) => startDepreciation(a, openedAt));
      const opened: Store = {
        ...withPl,
        status: { kind: "open" },
        openedAt,
        equipment,
        interior: { ...withPl.interior, assets: start(withPl.interior.assets) },
        exterior: { ...withPl.exterior, assets: start(withPl.exterior.assets) },
        seats: { ...withPl.seats, assets: start(withPl.seats.assets) },
        staff: { count: format.defaultStaffCount, hourlyWage: format.marketHourlyWage },
      };
      events.push({ type: "storeOpened", week: openedAt, storeId: id, companyId: store.companyId });
      return [id, opened];
    });
  return { state: { ...state, stores: recordFrom(stores) }, events };
}
