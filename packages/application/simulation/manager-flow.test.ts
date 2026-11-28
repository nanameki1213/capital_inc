// 店長を雇って人数と価格を任せ、何週か回す（#61〜#64）。
import { createInitialState, valuesOf, type GameState } from "@capital-inc/domain";
import { cafeMasterData as content, COFFEE_MACHINE, OVEN } from "@capital-inc/domain/test-support";
import { describe, expect, it } from "vitest";
import type { Command } from "../contracts";
import { applyCommand } from "../commands";
import { advance } from "./tick";

const run = (state: GameState, cmd: Command): GameState => {
  const r = applyCommand(state, cmd, { content });
  if (!r.ok) throw new Error(`${cmd.type}: ${r.error.kind}`);
  return r.state;
};

const start = createInitialState(42, content);
const company = valuesOf(start.companies).find(
  (c) => start.holdings[c.holdingId]?.controller.kind === "player",
);
const property = valuesOf(start.properties).find((p) => p.listing.kind === "available");
const brandId = company?.brandIds[0];
if (company === undefined || property === undefined || brandId === undefined)
  throw new Error("前提がない");

const opened = advance(
  run(start, {
    type: "openStore",
    companyId: company.id,
    propertyId: property.id,
    brandId,
    equipment: {
      [COFFEE_MACHINE]: { tier: 2, financing: "purchase" },
      [OVEN]: { tier: 2, financing: "purchase" },
    },
    interiorTier: 2,
    exteriorTier: 2,
    seats: Math.min(24, property.maxSeats),
  }),
  4,
  { content },
).state;
const store = valuesOf(opened.stores).find((s) => s.companyId === company.id);
if (store === undefined) throw new Error("店がない");

describe("店長に任せる", () => {
  it("開店すると候補が並び、選んで、人数と価格を任せられる", () => {
    const candidate = opened.companies[company.id]?.managerCandidates[0];
    expect(opened.companies[company.id]?.managerCandidates).toHaveLength(3);
    if (candidate === undefined) throw new Error("候補がない");
    let s = run(opened, { type: "appointManager", storeId: store.id, candidateId: candidate.id });
    s = run(s, { type: "setDelegation", storeId: store.id, duty: "staffCount", delegated: true });
    s = run(s, { type: "setDelegation", storeId: store.id, duty: "priceLevel", delegated: true });
    const { state: after, events } = advance(s, 30, { content });
    const delegateEvents = events.filter((e) => "by" in e && e.by === "delegate");
    expect(delegateEvents.length).toBeGreaterThan(0);
    expect(after.managers[candidate.id]?.weeksAsManager).toBe(30);
    // 店長の給料が、店舗損益計算書に載る
    expect(after.stores[store.id]?.plHistory.at(-1)?.sga.managerSalary).toBe(
      candidate.askingSalary,
    );
  });

  it("手で人数を変えると、人数を任せるのが外れる", () => {
    const candidate = opened.companies[company.id]?.managerCandidates[0];
    if (candidate === undefined) throw new Error("候補がない");
    let s = run(opened, { type: "appointManager", storeId: store.id, candidateId: candidate.id });
    s = run(s, { type: "setDelegation", storeId: store.id, duty: "staffCount", delegated: true });
    s = run(s, { type: "setStaffCount", storeId: store.id, count: 4 });
    // bot の会社も店長に任せている（#74）ので、この店の分だけを見る
    expect(valuesOf(s.delegations).filter((d) => d.scope.storeId === store.id)).toEqual([]);
  });
});
