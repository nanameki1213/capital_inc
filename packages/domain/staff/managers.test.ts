import { describe, expect, it } from "vitest";
import type { DelegationId, GameState, ManagerId, Store } from "../contracts";
import { createInitialState } from "../initial-state";
import { yen } from "../shared/money";
import { createRng, deriveRng } from "../shared/random";
import { valuesOf } from "../shared/record";
import { week } from "../shared/week";
import { cafeMasterData as content } from "../test-support/cafe-master-data";
import {
  appointManager,
  assignManager,
  dismissManager,
  generateCandidate,
  growManagers,
  refreshCandidates,
  setManagerSalary,
} from "./managers";

const ctx = (s: GameState) => ({ content, rng: deriveRng(s.seed, s.week, "staff") });
const base = refreshCandidates(
  createInitialState(42, content),
  ctx(createInitialState(42, content)),
);
const stores = valuesOf(base.stores).sort((a, b) => a.id.localeCompare(b.id));
// 2店を持つ bot の会社
const twoStoreCompany = valuesOf(base.companies).find(
  (c) => stores.filter((s) => s.companyId === c.id).length === 2,
);
if (twoStoreCompany === undefined) throw new Error("2店の会社がない");
const [storeA, storeB] = stores.filter((s) => s.companyId === twoStoreCompany.id) as [Store, Store];
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => {
  if (!r.ok) throw new Error("失敗した");
  return r as Extract<T, { ok: true }>;
};
const firstCandidate = (s: GameState) => {
  const c = s.companies[twoStoreCompany.id]?.managerCandidates[0];
  if (c === undefined) throw new Error("候補がない");
  return c;
};

describe("候補", () => {
  it("開店している店がある会社に3人ずつ並ぶ。プレイヤー（店なし）には並ばない", () => {
    for (const c of valuesOf(base.companies)) {
      const has = valuesOf(base.stores).some(
        (s) => s.companyId === c.id && s.status.kind === "open",
      );
      expect(c.managerCandidates).toHaveLength(has ? 3 : 0);
    }
  });

  it("能力は20〜80を会社の評判で寄せ、希望の給料は能力に応じて1,000円単位", () => {
    const high = generateCandidate(
      { id: "manager-1" as ManagerId, week: week(0), reputation: 80, content },
      createRng(1),
    ).value;
    const low = generateCandidate(
      { id: "manager-1" as ManagerId, week: week(0), reputation: 20, content },
      createRng(1),
    ).value;
    expect(high.abilities.operations - low.abilities.operations).toBeCloseTo(12);
    const avg =
      (high.abilities.operations + high.abilities.coaching + high.abilities.leadership) / 3;
    expect(high.askingSalary).toBe(Math.round((30_000 + 400 * avg) / 1_000) * 1_000);
    expect(high.availableUntil).toBeGreaterThanOrEqual(3);
    expect(high.availableUntil).toBeLessThanOrEqual(5);
    expect(high.name).toMatch(/^\S+ \S+$/);
  });

  it("期限が来た候補は外し、毎週3人まで足す", () => {
    let s = base;
    for (let w = 0; w < 10; w++) {
      s = { ...refreshCandidates(s, ctx(s)), week: week(w + 1) };
      for (const c of s.companies[twoStoreCompany.id]?.managerCandidates ?? []) {
        expect(c.availableUntil).toBeGreaterThan(s.week);
      }
      expect(s.companies[twoStoreCompany.id]?.managerCandidates).toHaveLength(3);
    }
  });
});

describe("選任と配置", () => {
  it("候補から選ぶと、給料と相場は希望の給料。候補の一覧から外れ、店に置かれる", () => {
    const cand = firstCandidate(base);
    const r = ok(appointManager(base, storeA.id, cand.id));
    expect(r.state.managers[cand.id]).toEqual({
      id: cand.id,
      companyId: twoStoreCompany.id,
      name: cand.name,
      abilities: cand.abilities,
      weeklySalary: cand.askingSalary,
      marketSalary: cand.askingSalary,
      hiredAt: 0,
      weeksAsManager: 0,
      storeId: storeA.id,
    });
    expect(r.state.stores[storeA.id]?.managerId).toBe(cand.id);
    expect(r.state.companies[twoStoreCompany.id]?.managerCandidates.map((c) => c.id)).not.toContain(
      cand.id,
    );
    expect(r.events).toEqual([
      { type: "managerAppointed", week: 0, managerId: cand.id, storeId: storeA.id },
    ]);
  });

  it("店長がいる店に選ぶと、いまの店長はどの店にも置かれていない状態になる", () => {
    const first = ok(appointManager(base, storeA.id, firstCandidate(base).id));
    const second = ok(appointManager(first.state, storeA.id, firstCandidate(first.state).id));
    const old = first.state.stores[storeA.id]?.managerId as ManagerId;
    expect(second.state.managers[old]?.storeId).toBeNull();
    expect(second.state.stores[storeA.id]?.managerId).not.toBe(old);
  });

  it("別の店へ配置すると、前の店からは外れ、前の店の Delegation は消える", () => {
    const first = ok(appointManager(base, storeA.id, firstCandidate(base).id));
    const managerId = first.state.stores[storeA.id]?.managerId as ManagerId;
    const did = "delegation-1" as DelegationId;
    const withDelegation: GameState = {
      ...first.state,
      delegations: {
        [did]: {
          id: did,
          delegate: { kind: "manager", managerId },
          scope: { kind: "store", storeId: storeA.id },
          duties: ["priceLevel"],
          policy: { kind: "standard" },
        },
      },
    };
    const moved = ok(assignManager(withDelegation, storeB.id, managerId));
    expect(moved.state.stores[storeA.id]?.managerId).toBeNull();
    expect(moved.state.stores[storeB.id]?.managerId).toBe(managerId);
    expect(moved.state.managers[managerId]?.storeId).toBe(storeB.id);
    expect(moved.state.delegations).toEqual({});
  });

  it("ほかの会社の店長は配置できない。ない候補は選べない。開店していない店には置けない", () => {
    const first = ok(appointManager(base, storeA.id, firstCandidate(base).id));
    const managerId = first.state.stores[storeA.id]?.managerId as ManagerId;
    const other = stores.find((s) => s.companyId !== twoStoreCompany.id) as Store;
    expect(assignManager(first.state, other.id, managerId)).toEqual({
      ok: false,
      error: { kind: "notFound", id: managerId },
    });
    expect(appointManager(base, storeA.id, "manager-999" as ManagerId)).toEqual({
      ok: false,
      error: { kind: "notFound", id: "manager-999" },
    });
    const closed: GameState = {
      ...base,
      stores: {
        ...base.stores,
        [storeA.id]: { ...storeA, status: { kind: "constructing", completesAt: week(3) } },
      },
    };
    expect(appointManager(closed, storeA.id, firstCandidate(base).id)).toEqual({
      ok: false,
      error: { kind: "storeNotOpen" },
    });
  });
});

describe("解雇", () => {
  it("店長を消し、店の士気を働いた週数に応じて下げる", () => {
    const first = ok(appointManager(base, storeA.id, firstCandidate(base).id));
    const managerId = first.state.stores[storeA.id]?.managerId as ManagerId;
    const hired = first.state.managers[managerId];
    if (hired === undefined) throw new Error("店長がいない");
    const veteran: GameState = {
      ...first.state,
      managers: { ...first.state.managers, [managerId]: { ...hired, weeksAsManager: 20 } },
    };
    const r = ok(dismissManager(veteran, managerId, content));
    expect(r.state.managers[managerId]).toBeUndefined();
    expect(r.state.stores[storeA.id]?.managerId).toBeNull();
    expect(r.state.stores[storeA.id]?.morale).toBe(storeA.morale - 15);
    expect(r.events).toEqual([
      { type: "managerDismissed", week: 0, managerId, storeId: storeA.id },
    ]);
  });
});

describe("給料", () => {
  it("相場の0.8〜2.0倍の整数", () => {
    const first = ok(appointManager(base, storeA.id, firstCandidate(base).id));
    const managerId = first.state.stores[storeA.id]?.managerId as ManagerId;
    const market = first.state.managers[managerId]?.marketSalary ?? 0;
    const r = ok(setManagerSalary(first.state, managerId, yen(market * 2), content));
    expect(r.state.managers[managerId]?.weeklySalary).toBe(market * 2);
    expect(r.events[0]).toMatchObject({
      type: "managerSalaryChanged",
      from: market,
      to: market * 2,
    });
    expect(setManagerSalary(first.state, managerId, yen(market * 2 + 1), content)).toEqual({
      ok: false,
      error: { kind: "outOfRange", field: "weeklySalary" },
    });
    expect(setManagerSalary(first.state, managerId, yen(Math.ceil(market * 0.8)), content).ok).toBe(
      true,
    );
  });
});

describe("育ち方", () => {
  it("開店している店に置かれている店長だけ、毎週経験が1週増え、能力が0.2ずつ伸びる", () => {
    const first = ok(appointManager(base, storeA.id, firstCandidate(base).id));
    const managerId = first.state.stores[storeA.id]?.managerId as ManagerId;
    const before = first.state.managers[managerId];
    const after = growManagers(first.state, ctx(first.state)).managers[managerId];
    expect(after?.weeksAsManager).toBe(1);
    expect(after?.abilities.operations).toBeCloseTo((before?.abilities.operations ?? 0) + 0.2);
    const idle = ok(appointManager(first.state, storeA.id, firstCandidate(first.state).id)).state;
    expect(growManagers(idle, ctx(idle)).managers[managerId]?.weeksAsManager).toBe(0);
  });
});
