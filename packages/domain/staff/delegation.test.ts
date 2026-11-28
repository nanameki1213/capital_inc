import { describe, expect, it } from "vitest";
import type { GameState, ManagerId, Store } from "../contracts";
import { createInitialState } from "../initial-state";
import { valuesOf } from "../shared/record";
import { week } from "../shared/week";
import { cafeMasterData as content } from "../test-support/cafe-master-data";
import { setDelegation } from "./delegation";

const base = createInitialState(42, content);
const store = valuesOf(base.stores).sort((a, b) => a.id.localeCompare(b.id))[0] as Store;
const managerId = "manager-1" as ManagerId;
const withManager: GameState = {
  ...base,
  stores: { ...base.stores, [store.id]: { ...store, managerId } },
};
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => {
  if (!r.ok) throw new Error("失敗した");
  return r as Extract<T, { ok: true }>;
};

describe("setDelegation", () => {
  it("任せると、店長へのその店の Delegation を作る。項目を足していける", () => {
    const one = ok(setDelegation(withManager, store.id, "priceLevel", true));
    const [d] = valuesOf(one.state.delegations);
    expect(d).toMatchObject({
      delegate: { kind: "manager", managerId },
      scope: { kind: "store", storeId: store.id },
      duties: ["priceLevel"],
      policy: { kind: "standard" },
    });
    const two = ok(setDelegation(one.state, store.id, "staffCount", true));
    expect(valuesOf(two.state.delegations)).toHaveLength(1);
    expect(valuesOf(two.state.delegations)[0]?.duties).toEqual(["staffCount", "priceLevel"]);
    expect(one.events).toEqual([]);
  });

  it("任せないと項目を外し、空になったら Delegation を消す", () => {
    const both = ok(
      setDelegation(
        ok(setDelegation(withManager, store.id, "priceLevel", true)).state,
        store.id,
        "staffCount",
        true,
      ),
    );
    const less = ok(setDelegation(both.state, store.id, "priceLevel", false));
    expect(valuesOf(less.state.delegations)[0]?.duties).toEqual(["staffCount"]);
    const none = ok(setDelegation(less.state, store.id, "staffCount", false));
    expect(none.state.delegations).toEqual({});
  });

  it("店長がいない店、開店していない店、ない店では切り替えられない", () => {
    expect(setDelegation(base, store.id, "priceLevel", true)).toEqual({
      ok: false,
      error: { kind: "noManager" },
    });
    const closed: GameState = {
      ...withManager,
      stores: {
        ...withManager.stores,
        [store.id]: { ...store, managerId, status: { kind: "constructing", completesAt: week(3) } },
      },
    };
    expect(setDelegation(closed, store.id, "priceLevel", true)).toEqual({
      ok: false,
      error: { kind: "storeNotOpen" },
    });
    expect(setDelegation(base, "store-999" as never, "priceLevel", true)).toEqual({
      ok: false,
      error: { kind: "notFound", id: "store-999" },
    });
  });
});
