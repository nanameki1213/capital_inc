import { describe, expect, it } from "vitest";
import type { DelegationId, GameState, ManagerId, Store } from "../contracts";
import { createInitialState } from "../initial-state";
import { yen } from "../shared/money";
import { deriveRng } from "../shared/random";
import { valuesOf } from "../shared/record";
import { week } from "../shared/week";
import { cafeMasterData as content, COFFEE_MACHINE, OVEN } from "../test-support/cafe-master-data";
import { closeOutStores, closeStore, closingCost } from "./closing";

const base = createInitialState(42, content);
const store0 = valuesOf(base.stores).sort((a, b) => a.id.localeCompare(b.id))[0] as Store;
// コーヒーの機械はリース（週9,500円、週104まで）、オーブンは買って20週償却ずみ、内装・外装・席も少し償却ずみ
const store: Store = {
  ...store0,
  equipment: {
    ...store0.equipment,
    [COFFEE_MACHINE]: {
      tier: 2,
      holding: {
        kind: "leased",
        lease: {
          weeklyPayment: yen(9_500),
          originalWeeklyPayment: yen(9_500),
          startedAt: week(0),
          endsAt: week(104),
          renewals: 0,
        },
      },
    },
    [OVEN]: {
      tier: 2,
      holding: {
        kind: "purchased",
        asset: {
          acquisitionCost: yen(450_000),
          depreciatedTotal: yen(77_880),
          depreciationStartsAt: week(0),
        },
      },
    },
  },
  interior: {
    tier: 2,
    assets: [
      {
        acquisitionCost: yen(1_500_000),
        depreciatedTotal: yen(259_600),
        depreciationStartsAt: week(0),
      },
    ],
  },
  exterior: {
    tier: 2,
    assets: [
      {
        acquisitionCost: yen(500_000),
        depreciatedTotal: yen(86_540),
        depreciationStartsAt: week(0),
      },
    ],
  },
  seats: {
    count: 20,
    assets: [
      {
        acquisitionCost: yen(600_000),
        depreciatedTotal: yen(103_840),
        depreciationStartsAt: week(0),
      },
    ],
  },
};
const managerId = "manager-1" as ManagerId;
const did = "delegation-1" as DelegationId;
const state: GameState = {
  ...base,
  week: week(20),
  stores: { ...base.stores, [store.id]: { ...store, managerId } },
  managers: {
    [managerId]: { id: managerId, companyId: store.companyId, storeId: store.id } as never,
  }, // テストで使う欄だけ
  delegations: {
    [did]: {
      id: did,
      delegate: { kind: "manager", managerId },
      scope: { kind: "store", storeId: store.id },
      duties: ["staffCount"],
      policy: { kind: "standard" },
    },
  },
};

describe("closingCost", () => {
  it("設備は帳簿の額で売り、リースは残り84週分＋1割、内装・外装・席は帳簿の残りが損失", () => {
    expect(closingCost(store, week(20), content)).toEqual({
      equipmentSale: 450_000 - 77_880,
      leaseSettlement: 9_500 * 84 + 79_800,
      writeOff: 1_500_000 - 259_600 + (500_000 - 86_540) + (600_000 - 103_840),
    });
  });
});

describe("closeStore", () => {
  it("状態を閉店にし、店長を店から外し、その店の Delegation を消す。お金はまだ動かない", () => {
    const r = closeStore(state, store.id);
    if (!r.ok) throw new Error(r.error.kind);
    expect(r.state.stores[store.id]?.status).toEqual({ kind: "closed", at: 20 });
    expect(r.state.stores[store.id]?.managerId).toBeNull();
    expect(r.state.managers[managerId]).toMatchObject({ storeId: null });
    expect(r.state.delegations).toEqual({});
    expect(r.state.companies).toEqual(state.companies);
    expect(r.events).toEqual([
      { type: "storeClosed", week: 20, storeId: store.id, companyId: store.companyId },
    ]);
  });

  it("工事中の店や、ない店は閉められない", () => {
    const constructing: GameState = {
      ...state,
      stores: {
        ...state.stores,
        [store.id]: { ...store, status: { kind: "constructing", completesAt: week(22) } },
      },
    };
    expect(closeStore(constructing, store.id)).toEqual({
      ok: false,
      error: { kind: "storeNotOpen" },
    });
    expect(closeStore(state, "store-999" as never)).toEqual({
      ok: false,
      error: { kind: "notFound", id: "store-999" },
    });
  });
});

describe("closeOutStores", () => {
  it("閉店した週の店舗損益計算書：売上と費用は0、特別損失に違約金と帳簿の残り", () => {
    const closed = closeStore(state, store.id);
    if (!closed.ok) throw new Error(closed.error.kind);
    const out = closeOutStores(closed.state, {
      content,
      rng: deriveRng(state.seed, state.week, "storeOperation"),
    });
    const pl = out.state.stores[store.id]?.plHistory.at(-1);
    const cost = closingCost(store, week(20), content);
    expect(pl?.week).toBe(20);
    expect(pl?.sales).toBe(0);
    expect(pl?.sga.rent).toBe(0);
    expect(pl?.extraordinaryLosses).toEqual({
      leasePenalty: cost.leaseSettlement,
      lossOnSale: 0,
      writeOff: cost.writeOff,
    });
    expect(out.events).toEqual([
      {
        type: "leaseTerminatedEarly",
        week: 20,
        storeId: store.id,
        equipmentTypeId: COFFEE_MACHINE,
        remaining: 798_000,
        penalty: 79_800,
      },
    ]);
  });

  it("閉店した次の週からは、記録を足さない", () => {
    const closed = closeStore(state, store.id);
    if (!closed.ok) throw new Error(closed.error.kind);
    const next = { ...closed.state, week: week(21) };
    expect(
      closeOutStores(next, { content, rng: deriveRng(state.seed, next.week, "storeOperation") })
        .state,
    ).toEqual(next);
  });
});
