import { describe, expect, it } from "vitest";
import type { Delegation, DelegationId, GameState, ManagerId, Store } from "../contracts";
import { createInitialState } from "../initial-state";
import { yen } from "../shared/money";
import { valuesOf } from "../shared/record";
import { week } from "../shared/week";
import { cafeMasterData as content } from "../test-support/cafe-master-data";
import { setHourlyWage, setPriceLevel, setStaffCount } from "./adjustments";

const base = createInitialState(42, content);
const store = valuesOf(base.stores).sort((a, b) => a.id.localeCompare(b.id))[0] as Store; // bot の開店済みの店
const delegationId = "delegation-1" as DelegationId;
const delegated = (duties: Delegation["duties"]): GameState => ({
  ...base,
  delegations: {
    [delegationId]: {
      id: delegationId,
      delegate: { kind: "manager", managerId: "manager-1" as ManagerId },
      scope: { kind: "store", storeId: store.id },
      duties,
      policy: { kind: "standard" },
    },
  },
});
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => {
  if (!r.ok) throw new Error("失敗した");
  return r as Extract<T, { ok: true }>;
};

describe("setPriceLevel", () => {
  it("80〜130 の5刻みだけ受け付け、出来事を出す", () => {
    const r = ok(setPriceLevel(base, store.id, 110, "owner", content));
    expect(r.state.stores[store.id]?.priceLevel).toBe(110);
    expect(r.events).toEqual([
      {
        type: "priceLevelChanged",
        week: 0,
        storeId: store.id,
        from: store.priceLevel,
        to: 110,
        by: "owner",
      },
    ]);
    for (const bad of [75, 135, 102, 100.5]) {
      expect(setPriceLevel(base, store.id, bad, "owner", content)).toEqual({
        ok: false,
        error: { kind: "outOfRange", field: "priceLevel" },
      });
    }
  });

  it("同じ値なら何も変えずに成功で返す", () => {
    expect(setPriceLevel(base, store.id, store.priceLevel, "owner", content)).toEqual({
      ok: true,
      state: base,
      events: [],
    });
  });

  it("手で変えると、任せていた価格が外れる。ほかに任せる項目がなければ Delegation を消す", () => {
    const both = ok(
      setPriceLevel(delegated(["priceLevel", "staffCount"]), store.id, 110, "owner", content),
    );
    expect(both.state.delegations[delegationId]?.duties).toEqual(["staffCount"]);
    const only = ok(setPriceLevel(delegated(["priceLevel"]), store.id, 110, "owner", content));
    expect(only.state.delegations[delegationId]).toBeUndefined();
  });

  it("任された店長が変えたときは、任せるのを外さない", () => {
    const r = ok(setPriceLevel(delegated(["priceLevel"]), store.id, 110, "delegate", content));
    expect(r.state.delegations[delegationId]?.duties).toEqual(["priceLevel"]);
    expect(r.events[0]).toMatchObject({ by: "delegate" });
  });

  it("開店していない店、ない店、倒産した会社の店は変えられない", () => {
    const constructing: GameState = {
      ...base,
      stores: {
        ...base.stores,
        [store.id]: { ...store, status: { kind: "constructing", completesAt: week(3) } },
      },
    };
    expect(setPriceLevel(constructing, store.id, 110, "owner", content)).toEqual({
      ok: false,
      error: { kind: "storeNotOpen" },
    });
    expect(setPriceLevel(base, "store-999" as never, 110, "owner", content)).toEqual({
      ok: false,
      error: { kind: "notFound", id: "store-999" },
    });
    const company = base.companies[store.companyId];
    if (company === undefined) throw new Error("会社がない");
    const bankrupt: GameState = {
      ...base,
      companies: {
        ...base.companies,
        [company.id]: { ...company, solvency: { kind: "bankrupt", at: week(0) } },
      },
    };
    expect(setPriceLevel(bankrupt, store.id, 110, "owner", content)).toEqual({
      ok: false,
      error: { kind: "bankrupt" },
    });
  });
});

describe("setStaffCount", () => {
  it("3人から2人に減らすと、士気がその場で約13下がる", () => {
    const r = ok(setStaffCount(base, store.id, 2, "owner", content));
    expect(r.state.stores[store.id]?.staff.count).toBe(2);
    expect(r.state.stores[store.id]?.morale).toBeCloseTo(60 - 40 / 3);
    expect(r.events).toEqual([
      { type: "staffCountChanged", week: 0, storeId: store.id, from: 3, to: 2, by: "owner" },
    ]);
  });

  it("増やしても士気は上がらない。減らしてから増やしなおしても戻らない", () => {
    const up = ok(setStaffCount(base, store.id, 5, "owner", content));
    expect(up.state.stores[store.id]?.morale).toBe(60);
    const down = ok(setStaffCount(base, store.id, 2, "owner", content));
    const back = ok(setStaffCount(down.state, store.id, 3, "owner", content));
    expect(back.state.stores[store.id]?.morale).toBeCloseTo(60 - 40 / 3);
  });

  it("士気は0より下がらない", () => {
    const low: GameState = {
      ...base,
      stores: { ...base.stores, [store.id]: { ...store, morale: 5 } },
    };
    expect(
      ok(setStaffCount(low, store.id, 1, "owner", content)).state.stores[store.id]?.morale,
    ).toBe(0);
  });

  it("1〜12人の整数だけ。手で変えると任せていた人数が外れる", () => {
    for (const bad of [0, 13, 2.5]) {
      expect(setStaffCount(base, store.id, bad, "owner", content)).toEqual({
        ok: false,
        error: { kind: "outOfRange", field: "staffCount" },
      });
    }
    const r = ok(
      setStaffCount(delegated(["staffCount", "priceLevel"]), store.id, 4, "owner", content),
    );
    expect(r.state.delegations[delegationId]?.duties).toEqual(["priceLevel"]);
  });
});

describe("setHourlyWage", () => {
  it("相場（1,100円）の0.8〜2.0倍の整数。士気はその場では動かない", () => {
    const r = ok(setHourlyWage(base, store.id, yen(1_300), content));
    expect(r.state.stores[store.id]?.staff.hourlyWage).toBe(1_300);
    expect(r.state.stores[store.id]?.morale).toBe(store.morale);
    expect(r.events).toEqual([
      { type: "hourlyWageChanged", week: 0, storeId: store.id, from: 1_100, to: 1_300 },
    ]);
    expect(setHourlyWage(base, store.id, yen(880), content).ok).toBe(true);
    expect(setHourlyWage(base, store.id, yen(2_200), content).ok).toBe(true);
    for (const bad of [879, 2_201]) {
      expect(setHourlyWage(base, store.id, yen(bad), content)).toEqual({
        ok: false,
        error: { kind: "outOfRange", field: "hourlyWage" },
      });
    }
  });
});
