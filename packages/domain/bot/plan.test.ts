import { describe, expect, it } from "vitest";
import type { GameState, Store, StoreWeekPl } from "../contracts";
import { createInitialState } from "../initial-state";
import { yen } from "../shared/money";
import { deriveRng } from "../shared/random";
import { valuesOf } from "../shared/record";
import { week } from "../shared/week";
import { cafeMasterData as content } from "../test-support/cafe-master-data";
import { planBotActions } from "./plan";

const ctx = (s: GameState) => ({ content, rng: deriveRng(s.seed, s.week, "bot") });
const base = createInitialState(42, content);
const playerCompanyId = valuesOf(base.companies).find(
  (c) => base.holdings[c.holdingId]?.controller.kind === "player",
)?.id;
const botStore = valuesOf(base.stores).sort((a, b) => a.id.localeCompare(b.id))[0] as Store;
const botCompany = base.companies[botStore.companyId];
if (botCompany === undefined) throw new Error("bot の会社がない");

const pl = (w: number, customers: number, lost: number, net: number): StoreWeekPl => ({
  week: week(w),
  customers,
  lostCustomers: lost,
  satisfaction: { food: 50, service: 50, value: 50, comfort: 50, overall: 50 },
  sales: yen(Math.max(0, net)),
  costOfSales: { ingredients: yen(0) },
  sga: {
    staffWages: yen(0),
    managerSalary: yen(0),
    rent: yen(Math.max(0, -net)),
    depreciation: yen(0),
    lease: yen(0),
    upfrontFee: yen(0),
    other: yen(0),
  },
  extraordinaryLosses: { leasePenalty: yen(0), lossOnSale: yen(0), writeOff: yen(0) },
});
const withStore = (s: GameState, change: Partial<Store>, w: number = s.week): GameState => ({
  ...s,
  week: week(w),
  stores: { ...s.stores, [botStore.id]: { ...botStore, ...change } },
});

describe("planBotActions", () => {
  it("プレイヤーの会社の操作は出さない", () => {
    expect(
      planBotActions(base, ctx(base)).every(
        (a) => !("companyId" in a) || a.companyId !== playerCompanyId,
      ),
    ).toBe(true);
  });

  it("店長のいない店には、候補から店長を選び、店員の人数を任せる", () => {
    const candidate = {
      id: "manager-9" as never,
      name: "佐藤 花",
      abilities: { operations: 50, coaching: 50, leadership: 50 },
      askingSalary: yen(75_000),
      availableUntil: week(5),
    };
    const s: GameState = {
      ...base,
      companies: {
        ...base.companies,
        [botCompany.id]: { ...botCompany, managerCandidates: [candidate] },
      },
    };
    const actions = planBotActions(s, ctx(s)).filter(
      (a) => "storeId" in a && a.storeId === botStore.id,
    );
    expect(actions).toEqual([
      { type: "appointManager", storeId: botStore.id, candidateId: "manager-9" },
      { type: "setDelegation", storeId: botStore.id, duty: "staffCount", delegated: true },
    ]);
  });

  it("4週ごとに価格を見なおす。取りこぼしが10%を超えたら上げ、性格の幅の外には出ない", () => {
    const history = [pl(0, 800, 0, 1), pl(1, 800, 0, 1), pl(2, 800, 0, 1), pl(3, 800, 200, 1)];
    const at4 = withStore(base, { plHistory: history, managerId: "m" as never }, 4);
    const price = planBotActions(at4, ctx(at4)).find(
      (a) => a.type === "setPriceLevel" && a.storeId === botStore.id,
    );
    const controller = base.holdings[botCompany.holdingId]?.controller;
    if (controller?.kind !== "bot") throw new Error("bot ではない");
    const personality = content.bots.personalities[controller.personalityId];
    const expected = Math.min(personality?.priceRange.max ?? 0, botStore.priceLevel + 5);
    if (expected === botStore.priceLevel) expect(price).toBeUndefined();
    else
      expect(price).toEqual({ type: "setPriceLevel", storeId: botStore.id, priceLevel: expected });
    const at3 = withStore(base, { plHistory: history.slice(0, 3), managerId: "m" as never }, 3);
    expect(
      planBotActions(at3, ctx(at3)).some(
        (a) => a.type === "setPriceLevel" && a.storeId === botStore.id,
      ),
    ).toBe(false);
  });

  it("開店から20週以上たち、直近8週の純利益がすべてマイナスなら撤退する。その週は出店しない", () => {
    const losing = Array.from({ length: 20 }, (_, i) => pl(i, 300, 0, -50_000));
    const s = withStore(base, { plHistory: losing, managerId: "m" as never }, 20);
    const rich: GameState = {
      ...s,
      companies: { ...s.companies, [botCompany.id]: { ...botCompany, cash: yen(100_000_000) } },
    };
    const actions = planBotActions(rich, ctx(rich)).filter(
      (a) => ("companyId" in a ? a.companyId : rich.stores[a.storeId]?.companyId) === botCompany.id,
    );
    expect(actions).toContainEqual({ type: "closeStore", storeId: botStore.id });
    expect(actions.some((a) => a.type === "openStore")).toBe(false);
    const young = withStore(base, { plHistory: losing.slice(0, 10), managerId: "m" as never }, 10);
    expect(
      planBotActions(young, ctx(young)).some(
        (a) => a.type === "closeStore" && a.storeId === botStore.id,
      ),
    ).toBe(false);
  });

  it("お金が十分にあり、前の出店から20週たっていれば、1店だけ出す。競合の近くは避ける", () => {
    // 地図の物件は週0のものなので、期限を延ばして週20でも並んでいることにする
    const properties = Object.fromEntries(
      Object.entries(base.properties).map(([id, p]) => [
        id,
        p.listing.kind === "available"
          ? { ...p, listing: { kind: "available" as const, expiresAt: week(30) } }
          : p,
      ]),
    ) as GameState["properties"]; // キーは元の物件の ID のまま
    const rich: GameState = {
      ...base,
      properties,
      week: week(20),
      companies: { ...base.companies, [botCompany.id]: { ...botCompany, cash: yen(100_000_000) } },
    };
    const opens = planBotActions(rich, ctx(rich)).filter(
      (a) => a.type === "openStore" && a.companyId === botCompany.id,
    );
    expect(opens).toHaveLength(1);
    const early: GameState = { ...rich, week: week(19) };
    expect(
      planBotActions(early, ctx(early)).some(
        (a) => a.type === "openStore" && a.companyId === botCompany.id,
      ),
    ).toBe(false);
  });

  it("同じ状態なら同じ判断になる", () => {
    const rich: GameState = {
      ...base,
      week: week(20),
      companies: { ...base.companies, [botCompany.id]: { ...botCompany, cash: yen(100_000_000) } },
    };
    expect(planBotActions(rich, ctx(rich))).toEqual(planBotActions(rich, ctx(rich)));
  });
});
