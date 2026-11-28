// 営業の売上と費用（docs/design/store-sales-and-costs.md）。1ティックの3番目で呼ぶ。
import type {
  DepreciableAsset,
  EquipmentSlot,
  FormatDef,
  GameEvent,
  GameState,
  Lease,
  MasterData,
  Rules,
  Store,
  StoreWeekPl,
  SystemOutput,
  TickContext,
} from "../contracts";
import { addYen, roundYen, subYen, type Yen, yen, ZERO_YEN } from "../shared/money";
import { entriesOf, lookup, recordFrom, valuesOf } from "../shared/record";
import { addWeeks, type Week } from "../shared/week";
import { tierIndex } from "./assets";

const average = (xs: readonly number[]) =>
  xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length;

/** 客1人あたりの売上（客単価）と食材費。価格の水準は売上にだけかかる（設計 2章）。 */
export function perCustomer(
  store: Store,
  format: FormatDef,
): { readonly spend: number; readonly ingredientCost: number } {
  let spend = 0;
  let ingredientCost = 0;
  const items = valuesOf(format.menu);
  for (const [categoryId, category] of entriesOf(format.categories)) {
    const inCategory = items.filter((i) => i.categoryId === categoryId);
    spend += category.perCustomer * average(inCategory.map((i) => i.defaultPrice));
    ingredientCost += category.perCustomer * average(inCategory.map((i) => i.ingredientCost));
  }
  return { spend: (spend * store.priceLevel) / 100, ingredientCost };
}

/**
 * その週の減価償却費（設計 4章）。取得原価 × (1 − 残存価値) を減価償却の週数で割った額を毎週費用にし、
 * 累計がその額に届いたら止める。最後の週は端数だけ。
 */
export function depreciate(
  asset: DepreciableAsset,
  week: Week,
  rules: Rules,
): { readonly amount: Yen; readonly asset: DepreciableAsset } {
  if (asset.depreciationStartsAt === null || asset.depreciationStartsAt > week) {
    return { amount: ZERO_YEN, asset };
  }
  const target = roundYen(asset.acquisitionCost * (1 - rules.residualRate));
  const perWeek = roundYen(
    (asset.acquisitionCost * (1 - rules.residualRate)) / rules.depreciationWeeks,
  );
  const remaining = subYen(target, asset.depreciatedTotal);
  // 最後の週（depreciationWeeks 週目）は、丸めの端数も含めて残りをすべて費用にする。ちょうど2年で終わらせるため
  const isLastWeek = week - asset.depreciationStartsAt === rules.depreciationWeeks - 1;
  const amount =
    remaining <= 0 ? ZERO_YEN : isLastWeek || remaining < perWeek ? remaining : perWeek;
  return { amount, asset: { ...asset, depreciatedTotal: addYen(asset.depreciatedTotal, amount) } };
}

/** その週のリース料。期間が終わる週なら、元のリース料の2割で自動で借りなおす（設計 5章）。 */
export function chargeLease(
  lease: Lease,
  week: Week,
  rules: Rules,
): { readonly amount: Yen; readonly lease: Lease; readonly renewed: boolean } {
  if (lease.startedAt > week) return { amount: ZERO_YEN, lease, renewed: false };
  if (week < lease.endsAt) return { amount: lease.weeklyPayment, lease, renewed: false };
  const renewedLease: Lease = {
    ...lease,
    weeklyPayment: roundYen(lease.originalWeeklyPayment * rules.leaseRenewalRate),
    startedAt: week,
    endsAt: addWeeks(week, rules.leaseWeeks),
    renewals: lease.renewals + 1,
  };
  return { amount: renewedLease.weeklyPayment, lease: renewedLease, renewed: true };
}

function emptyWeekPl(week: Week): StoreWeekPl {
  return {
    week,
    customers: 0,
    lostCustomers: 0,
    satisfaction: { food: 0, service: 0, value: 0, comfort: 0, overall: 0 },
    sales: ZERO_YEN,
    costOfSales: { ingredients: ZERO_YEN },
    sga: {
      staffWages: ZERO_YEN,
      managerSalary: ZERO_YEN,
      rent: ZERO_YEN,
      depreciation: ZERO_YEN,
      lease: ZERO_YEN,
      upfrontFee: ZERO_YEN,
      other: ZERO_YEN,
    },
    extraordinaryLosses: { leasePenalty: ZERO_YEN, lossOnSale: ZERO_YEN, writeOff: ZERO_YEN },
  };
}

/** 1店の、その週の売上と費用。 */
function operateStore(
  store: Store,
  state: GameState,
  content: MasterData,
): { readonly store: Store; readonly events: readonly GameEvent[] } {
  const { rules } = content;
  const week = state.week;
  const brand = lookup(state.brands, store.brandId);
  const format = brand === undefined ? undefined : lookup(content.formats, brand.formatId);
  const property = lookup(state.properties, store.propertyId);
  if (format === undefined || property === undefined)
    throw new Error(`店の業態か物件がない: ${store.id}`);

  // 客の来店（#51）が書いたその週の記録。なければ客0人として足す（設計 6章）
  const last = store.plHistory.at(-1);
  const hasVisit = last?.week === week;
  const visit = hasVisit ? last : emptyWeekPl(week);

  // 売上と食材費
  const unit = perCustomer(store, format);
  const sales = roundYen(visit.customers * unit.spend);
  const ingredients = roundYen(visit.customers * unit.ingredientCost);

  // 減価償却
  let depreciation = ZERO_YEN;
  const dep = (asset: DepreciableAsset) => {
    const d = depreciate(asset, week, rules);
    depreciation = addYen(depreciation, d.amount);
    return d.asset;
  };
  // リース
  let lease = ZERO_YEN;
  const events: GameEvent[] = [];
  let upkeep = ZERO_YEN;
  const equipment = recordFrom(
    entriesOf(store.equipment).map(([typeId, slot]): [typeof typeId, EquipmentSlot] => {
      const def = lookup(content.equipmentTypes, typeId);
      if (def !== undefined) upkeep = addYen(upkeep, def.tiers[tierIndex(slot.tier)].weeklyUpkeep);
      if (slot.holding.kind === "purchased") {
        return [
          typeId,
          { ...slot, holding: { kind: "purchased", asset: dep(slot.holding.asset) } },
        ];
      }
      const charged = chargeLease(slot.holding.lease, week, rules);
      lease = addYen(lease, charged.amount);
      if (charged.renewed) {
        events.push({
          type: "leaseRenewed",
          week,
          storeId: store.id,
          equipmentTypeId: typeId,
          weeklyPayment: charged.lease.weeklyPayment,
        });
      }
      return [typeId, { ...slot, holding: { kind: "leased", lease: charged.lease } }];
    }),
  );
  const interior = { ...store.interior, assets: store.interior.assets.map(dep) };
  const exterior = { ...store.exterior, assets: store.exterior.assets.map(dep) };
  const seats = { ...store.seats, assets: store.seats.assets.map(dep) };
  upkeep = addYen(
    upkeep,
    content.interiorTiers[tierIndex(store.interior.tier)].weeklyUpkeep,
    content.exteriorTiers[tierIndex(store.exterior.tier)].weeklyUpkeep,
  );

  const manager = store.managerId === null ? undefined : lookup(state.managers, store.managerId);
  const pl: StoreWeekPl = {
    ...visit,
    sales,
    costOfSales: { ingredients },
    sga: {
      staffWages: yen(store.staff.count * store.staff.hourlyWage * rules.operatingHoursPerWeek),
      managerSalary: manager?.weeklySalary ?? ZERO_YEN,
      rent: property.weeklyRent,
      depreciation,
      lease,
      upfrontFee: visit.sga.upfrontFee,
      other: upkeep,
    },
  };
  const history = hasVisit ? [...store.plHistory.slice(0, -1), pl] : [...store.plHistory, pl];
  return { store: { ...store, equipment, interior, exterior, seats, plHistory: history }, events };
}

/**
 * 開店している店の、その週の売上と費用を埋める（設計 1章）。
 * 工事の最後の週の計算の終わりに開店した店（openedAt が次の週）は、まだ営業していないので入れない。
 */
export function operateOpenStores(state: GameState, ctx: TickContext): SystemOutput {
  const events: GameEvent[] = [];
  const stores = entriesOf(state.stores)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, store]): [typeof id, Store] => {
      if (store.status.kind !== "open" || store.openedAt === null || store.openedAt > state.week) {
        return [id, store];
      }
      const out = operateStore(store, state, ctx.content);
      events.push(...out.events);
      return [id, out.store];
    });
  return { state: { ...state, stores: recordFrom(stores) }, events };
}
