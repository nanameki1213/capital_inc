import { describe, expect, it } from "vitest";
import type { DelegationId, GameState, ManagerId, Store, StoreWeekPl } from "../contracts";
import { createInitialState } from "../initial-state";
import { yen } from "../shared/money";
import { deriveRng } from "../shared/random";
import { valuesOf } from "../shared/record";
import { week } from "../shared/week";
import { cafeMasterData as content } from "../test-support/cafe-master-data";
import { delegateDecisions, runDelegates } from "./delegates";

const base = createInitialState(42, content);
const store = valuesOf(base.stores).sort((a, b) => a.id.localeCompare(b.id))[0] as Store; // 開店は週0、店員3人
const perStaff = 70 * 7; // 1人分の人手の見込み（490人）
const pl = (
  w: number,
  customers: number,
  lost: number,
  sales = customers * 650,
  rent = 90_000,
): StoreWeekPl => ({
  week: week(w),
  customers,
  lostCustomers: lost,
  satisfaction: { food: 55, service: 50, value: 60, comfort: 45, overall: 52 },
  sales: yen(sales),
  costOfSales: { ingredients: yen(0) },
  sga: {
    staffWages: yen(0),
    managerSalary: yen(0),
    rent: yen(rent),
    depreciation: yen(0),
    lease: yen(0),
    upfrontFee: yen(0),
    other: yen(0),
  },
  extraordinaryLosses: { leasePenalty: yen(0), lossOnSale: yen(0), writeOff: yen(0) },
});
const at = (history: StoreWeekPl[], change: Partial<Store> = {}) => ({
  ...store,
  priceLevel: 100,
  // 3人の店として判断を確かめる（デフォルトは2人：#75）
  staff: { ...store.staff, count: 3 },
  plHistory: history,
  ...change,
});

describe("店員の人数の判断", () => {
  it("取りこぼしが5%を超え、人手をほぼ使い切り（1,470人の9割以上）、見込みを超える客が来たら1人増やす", () => {
    expect(delegateDecisions(at([pl(5, 1_400, 100)]), ["staffCount"], week(5), content)).toEqual({
      staffCount: 4,
    });
  });
  it("取りこぼしがあっても、人手の見込みに収まる（席や設備が詰まり）なら増やさない", () => {
    // 人手の見込み 1,470人のうち 1,100人しか入れていない（席が詰まり）。減らす余裕もない
    expect(delegateDecisions(at([pl(5, 1_100, 400)]), ["staffCount"], week(5), content)).toEqual(
      {},
    );
  });
  it("余裕が1.0人分を超えたら1人減らす", () => {
    expect(
      delegateDecisions(
        at([pl(5, Math.floor(3 * perStaff - 1.0 * perStaff) - 1, 0)]),
        ["staffCount"],
        week(5),
        content,
      ),
    ).toEqual({ staffCount: 2 });
    expect(delegateDecisions(at([pl(5, 1_000, 0)]), ["staffCount"], week(5), content)).toEqual({});
  });
  it("任されていなければ判断しない。その週の記録がなければ判断しない", () => {
    expect(
      delegateDecisions(at([pl(5, 900, 100)]), ["priceLevel"], week(5), content).staffCount,
    ).toBeUndefined();
    expect(delegateDecisions(at([pl(4, 900, 100)]), ["staffCount"], week(5), content)).toEqual({});
  });
});

describe("価格の判断", () => {
  it("2週に1回だけ見なおす。取りこぼしが10%を超えたら5%上げる", () => {
    expect(
      delegateDecisions(at([pl(0, 800, 100), pl(1, 800, 100)]), ["priceLevel"], week(1), content),
    ).toEqual({ priceLevel: 105 });
    expect(
      delegateDecisions(at([pl(1, 800, 100), pl(2, 800, 100)]), ["priceLevel"], week(2), content),
    ).toEqual({});
  });
  it("取りこぼしがなく営業利益が下がったら、前回と逆に動かす（前回上げていたら下げる）", () => {
    const raised = [pl(2, 800, 0, 800 * 650), pl(3, 700, 0, 700 * 680)];
    expect(
      delegateDecisions(at(raised, { priceLevel: 105 }), ["priceLevel"], week(3), content),
    ).toEqual({ priceLevel: 100 });
    const lowered = [pl(2, 800, 0, 800 * 650), pl(3, 790, 0, 790 * 620)];
    expect(
      delegateDecisions(at(lowered, { priceLevel: 95 }), ["priceLevel"], week(3), content),
    ).toEqual({ priceLevel: 100 });
  });
  it("80〜130%の外には動かさない", () => {
    expect(
      delegateDecisions(
        at([pl(0, 800, 100), pl(1, 800, 100)], { priceLevel: 130 }),
        ["priceLevel"],
        week(1),
        content,
      ),
    ).toEqual({});
  });
});

describe("runDelegates", () => {
  const managerId = "manager-1" as ManagerId;
  const did = "delegation-1" as DelegationId;
  const state: GameState = {
    ...base,
    week: week(5),
    stores: {
      ...base.stores,
      [store.id]: {
        ...store,
        staff: { ...store.staff, count: 3 },
        managerId,
        plHistory: [pl(5, 1_400, 100)],
      },
    },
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

  it("任された店長が、プレイヤーと同じ操作で人数を変える（by: delegate）。任せるのは外れない", () => {
    const out = runDelegates(state, {
      content,
      rng: deriveRng(state.seed, state.week, "storeOperation"),
    });
    expect(out.state.stores[store.id]?.staff.count).toBe(4);
    expect(out.events).toEqual([
      { type: "staffCountChanged", week: 5, storeId: store.id, from: 3, to: 4, by: "delegate" },
    ]);
    expect(out.state.delegations[did]?.duties).toEqual(["staffCount"]);
  });

  it("店長が店を離れていれば、何もしない", () => {
    const left: GameState = {
      ...state,
      stores: {
        ...state.stores,
        [store.id]: { ...(state.stores[store.id] as Store), managerId: null },
      },
    };
    expect(
      runDelegates(left, { content, rng: deriveRng(state.seed, state.week, "storeOperation") })
        .state,
    ).toEqual(left);
  });
});
