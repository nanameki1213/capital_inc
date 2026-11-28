// 閉店（docs/design/store-closing.md）。閉店を決めたときは状態だけを変え、お金はその週の計算で動かす。
import type {
  DepreciableAsset,
  GameEvent,
  GameState,
  MasterData,
  Store,
  StoreId,
  StoreWeekPl,
  SystemOutput,
  TickContext,
} from "../contracts";
import { addYen, mulYen, subYen, type Yen, yen, ZERO_YEN } from "../shared/money";
import { entriesOf, lookup, recordFrom, valuesOf } from "../shared/record";
import type { Week } from "../shared/week";

export type ClosingError =
  | { readonly kind: "notFound"; readonly id: string }
  | { readonly kind: "bankrupt" }
  | { readonly kind: "storeNotOpen" };

export type ClosingResult =
  | { readonly ok: true; readonly state: GameState; readonly events: readonly GameEvent[] }
  | { readonly ok: false; readonly error: ClosingError };

export interface ClosingCost {
  /** 買った設備を帳簿の額で売ったお金（入ってくる）。 */
  readonly equipmentSale: Yen;
  /** 残りのリース料 ＋ 違約金（出ていく）。 */
  readonly leaseSettlement: Yen;
  /** 内装・外装・席の帳簿の残り（損失。現金は動かない）。 */
  readonly writeOff: Yen;
}

const bookValue = (a: DepreciableAsset): Yen => subYen(a.acquisitionCost, a.depreciatedTotal);

/** 閉店にかかるお金と損失（設計 3章）。閉める前に画面で見せるためにも使う。 */
export function closingCost(store: Store, week: Week, content: MasterData): ClosingCost {
  let equipmentSale = ZERO_YEN;
  let leaseSettlement = ZERO_YEN;
  for (const slot of valuesOf(store.equipment)) {
    if (slot.holding.kind === "purchased") {
      equipmentSale = addYen(equipmentSale, bookValue(slot.holding.asset));
    } else {
      const lease = slot.holding.lease;
      const remaining = yen(lease.weeklyPayment * Math.max(0, lease.endsAt - week));
      const penalty = mulYen(remaining, content.rules.leaseEarlyTerminationPenaltyRate);
      leaseSettlement = addYen(leaseSettlement, remaining, penalty);
    }
  }
  const fixtures = [...store.interior.assets, ...store.exterior.assets, ...store.seats.assets];
  return { equipmentSale, leaseSettlement, writeOff: addYen(...fixtures.map(bookValue)) };
}

/** 閉店を決める。状態を閉店にし、店長を店から外す（設計 2章）。 */
export function closeStore(state: GameState, storeId: StoreId): ClosingResult {
  const store = lookup(state.stores, storeId);
  if (store === undefined) return { ok: false, error: { kind: "notFound", id: storeId } };
  const company = lookup(state.companies, store.companyId);
  if (company?.solvency.kind === "bankrupt") return { ok: false, error: { kind: "bankrupt" } };
  if (store.status.kind !== "open") return { ok: false, error: { kind: "storeNotOpen" } };

  // 店長は、どの店にも置かれていない店長として残す（#39 の 11章の10）。店長の扱いは staff の
  // assignManager と同じだが、機能フォルダどうしは import しないので、ここで同じことをする
  const managers =
    store.managerId === null
      ? state.managers
      : recordFrom(
          entriesOf(state.managers).map(([id, m]): [typeof id, typeof m] => [
            id,
            m.id === store.managerId ? { ...m, storeId: null } : m,
          ]),
        );
  const delegations = recordFrom(
    entriesOf(state.delegations).filter(([, d]) => d.scope.storeId !== storeId),
  );
  return {
    ok: true,
    state: {
      ...state,
      managers,
      delegations,
      stores: {
        ...state.stores,
        [storeId]: { ...store, status: { kind: "closed", at: state.week }, managerId: null },
      },
    },
    events: [{ type: "storeClosed", week: state.week, storeId, companyId: store.companyId }],
  };
}

function closingWeekPl(week: Week, cost: ClosingCost): StoreWeekPl {
  return {
    week,
    customers: 0,
    lostCustomers: 0,
    satisfaction: { food: 0, service: 0, value: 0, comfort: 0, overall: 0 },
    sales: ZERO_YEN,
    costOfSales: { ingredients: ZERO_YEN },
    // 閉店した週は営業せず、家賃もかからない（#73 の未決事項2の決定）
    sga: {
      staffWages: ZERO_YEN,
      managerSalary: ZERO_YEN,
      rent: ZERO_YEN,
      depreciation: ZERO_YEN,
      lease: ZERO_YEN,
      upfrontFee: ZERO_YEN,
      other: ZERO_YEN,
    },
    // 設備は帳簿の額で売るので、売却損は0（設計 3章）
    extraordinaryLosses: {
      leasePenalty: cost.leaseSettlement,
      lossOnSale: ZERO_YEN,
      writeOff: cost.writeOff,
    },
  };
}

/** その週に閉店した店の、最後の店舗損益計算書を書く。リースごとに leaseTerminatedEarly を出す。 */
export function closeOutStores(state: GameState, ctx: TickContext): SystemOutput {
  const events: GameEvent[] = [];
  const stores = entriesOf(state.stores)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, store]): [typeof id, Store] => {
      if (store.status.kind !== "closed" || store.status.at !== state.week) return [id, store];
      for (const [typeId, slot] of entriesOf(store.equipment)) {
        if (slot.holding.kind !== "leased") continue;
        const remaining = yen(
          slot.holding.lease.weeklyPayment * Math.max(0, slot.holding.lease.endsAt - state.week),
        );
        events.push({
          type: "leaseTerminatedEarly",
          week: state.week,
          storeId: id,
          equipmentTypeId: typeId,
          remaining,
          penalty: mulYen(remaining, ctx.content.rules.leaseEarlyTerminationPenaltyRate),
        });
      }
      const cost = closingCost(store, state.week, ctx.content);
      return [id, { ...store, plHistory: [...store.plHistory, closingWeekPl(state.week, cost)] }];
    });
  return { state: { ...state, stores: recordFrom(stores) }, events };
}
