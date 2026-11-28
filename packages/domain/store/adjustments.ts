// 店の調整の操作：価格・店員の人数・時給（docs/design/store-adjustments.md）。
// 任された店長の判断（#64）も、同じ関数を by: "delegate" で呼ぶ。
import type {
  ChangedBy,
  Company,
  DelegatedDuty,
  FormatDef,
  GameEvent,
  GameState,
  MasterData,
  Store,
  StoreId,
} from "../contracts";
import type { Yen } from "../shared/money";
import { entriesOf, lookup, recordFrom } from "../shared/record";

export type AdjustmentError =
  | { readonly kind: "notFound"; readonly id: string }
  | { readonly kind: "bankrupt" }
  | { readonly kind: "storeNotOpen" }
  | { readonly kind: "outOfRange"; readonly field: "priceLevel" | "staffCount" | "hourlyWage" };

export type AdjustmentResult =
  | { readonly ok: true; readonly state: GameState; readonly events: readonly GameEvent[] }
  | { readonly ok: false; readonly error: AdjustmentError };

interface Target {
  readonly store: Store;
  readonly company: Company;
  readonly format: FormatDef;
}

/** 店・会社・業態を引き、操作できる店かを確かめる（設計 2章）。 */
function findOpenStore(
  state: GameState,
  storeId: StoreId,
  content: MasterData,
):
  | { readonly ok: true; readonly target: Target }
  | { readonly ok: false; readonly error: AdjustmentError } {
  const store = lookup(state.stores, storeId);
  if (store === undefined) return { ok: false, error: { kind: "notFound", id: storeId } };
  const company = lookup(state.companies, store.companyId);
  if (company === undefined) return { ok: false, error: { kind: "notFound", id: store.companyId } };
  if (company.solvency.kind === "bankrupt") return { ok: false, error: { kind: "bankrupt" } };
  if (store.status.kind !== "open") return { ok: false, error: { kind: "storeNotOpen" } };
  const brand = lookup(state.brands, store.brandId);
  const format = brand === undefined ? undefined : lookup(content.formats, brand.formatId);
  if (format === undefined) throw new Error(`店の業態がない: ${store.brandId}`);
  return { ok: true, target: { store, company, format } };
}

/** プレイヤーが手で変えた項目は、任せるのを外す。任せる項目がなくなった Delegation は消す（D8）。 */
function withdrawDuty(state: GameState, storeId: StoreId, duty: DelegatedDuty): GameState {
  const delegations = entriesOf(state.delegations).flatMap(([id, d]): [typeof id, typeof d][] => {
    if (d.scope.storeId !== storeId || !d.duties.includes(duty)) return [[id, d]];
    const duties = d.duties.filter((x) => x !== duty);
    return duties.length === 0 ? [] : [[id, { ...d, duties }]];
  });
  return { ...state, delegations: recordFrom(delegations) };
}

function replaceStore(state: GameState, store: Store): GameState {
  return { ...state, stores: { ...state.stores, [store.id]: store } };
}

export function setPriceLevel(
  state: GameState,
  storeId: StoreId,
  priceLevel: number,
  by: ChangedBy,
  content: MasterData,
): AdjustmentResult {
  const found = findOpenStore(state, storeId, content);
  if (!found.ok) return found;
  const { min, max, step } = content.rules.priceLevel;
  if (
    !Number.isInteger(priceLevel) ||
    priceLevel < min ||
    priceLevel > max ||
    (priceLevel - min) % step !== 0
  ) {
    return { ok: false, error: { kind: "outOfRange", field: "priceLevel" } };
  }
  const { store } = found.target;
  const base = by === "owner" ? withdrawDuty(state, storeId, "priceLevel") : state;
  if (store.priceLevel === priceLevel) return { ok: true, state: base, events: [] };
  return {
    ok: true,
    state: replaceStore(base, { ...store, priceLevel }),
    events: [
      {
        type: "priceLevelChanged",
        week: state.week,
        storeId,
        from: store.priceLevel,
        to: priceLevel,
        by,
      },
    ],
  };
}

export function setStaffCount(
  state: GameState,
  storeId: StoreId,
  count: number,
  by: ChangedBy,
  content: MasterData,
): AdjustmentResult {
  const found = findOpenStore(state, storeId, content);
  if (!found.ok) return found;
  if (!Number.isInteger(count) || count < 1 || count > content.rules.maxStaffCount) {
    return { ok: false, error: { kind: "outOfRange", field: "staffCount" } };
  }
  const { store } = found.target;
  const base = by === "owner" ? withdrawDuty(state, storeId, "staffCount") : state;
  const from = store.staff.count;
  if (from === count) return { ok: true, state: base, events: [] };
  // 減らしたときは、その場で士気が下がる。増やしても上がらない（設計 4章）
  const { morale: rules } = content.rules;
  const morale =
    count < from
      ? Math.max(rules.min, store.morale - (rules.cutShockPerRate * (from - count)) / from)
      : store.morale;
  return {
    ok: true,
    state: replaceStore(base, { ...store, morale, staff: { ...store.staff, count } }),
    events: [{ type: "staffCountChanged", week: state.week, storeId, from, to: count, by }],
  };
}

export function setHourlyWage(
  state: GameState,
  storeId: StoreId,
  hourlyWage: Yen,
  content: MasterData,
): AdjustmentResult {
  const found = findOpenStore(state, storeId, content);
  if (!found.ok) return found;
  const { store, format } = found.target;
  const { min, max } = content.rules.wageRangeRate;
  const market = format.marketHourlyWage;
  if (
    !Number.isInteger(hourlyWage) ||
    hourlyWage < Math.ceil(market * min) ||
    hourlyWage > Math.floor(market * max)
  ) {
    return { ok: false, error: { kind: "outOfRange", field: "hourlyWage" } };
  }
  if (store.staff.hourlyWage === hourlyWage) return { ok: true, state, events: [] };
  // 士気はその場では動かさない。時給の高さで、週ごとに近づく先が変わる（#62）
  return {
    ok: true,
    state: replaceStore(state, { ...store, staff: { ...store.staff, hourlyWage } }),
    events: [
      {
        type: "hourlyWageChanged",
        week: state.week,
        storeId,
        from: store.staff.hourlyWage,
        to: hourlyWage,
      },
    ],
  };
}
