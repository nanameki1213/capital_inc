// 閉店して、その週の計算でお金が動くまでを tick で通す（#73）。
import { closingCost, createInitialState, valuesOf, type GameState } from "@capital-inc/domain";
import { cafeMasterData as content, COFFEE_MACHINE, OVEN } from "@capital-inc/domain/test-support";
import { describe, expect, it } from "vitest";
import type { Command } from "../contracts";
import { applyCommand } from "../commands";
import { advance, tick } from "./tick";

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

describe("閉店", () => {
  const opened = advance(
    run(start, {
      type: "openStore",
      companyId: company.id,
      propertyId: property.id,
      brandId,
      equipment: {
        [COFFEE_MACHINE]: { tier: 2, financing: "lease" },
        [OVEN]: { tier: 2, financing: "purchase" },
      },
      interiorTier: 2,
      exteriorTier: 2,
      seats: Math.min(20, property.maxSeats),
    }),
    10,
    { content },
  ).state;
  const store = valuesOf(opened.stores).find((s) => s.companyId === company.id);
  if (store === undefined) throw new Error("店がない");

  it("閉店した週の計算で、設備を売ったお金が入り、リースの残りと違約金が出ていく", () => {
    const closed = run(opened, { type: "closeStore", storeId: store.id });
    const cost = closingCost(store, opened.week, content);
    const { state: after, events } = tick(closed, { content });
    const cf = after.companies[company.id]?.cashFlowHistory.at(-1);
    expect(cf?.cashIn).toBe(cost.equipmentSale);
    expect(cf?.cashOut).toBe(cost.leaseSettlement);
    expect(after.companies[company.id]?.cash).toBe(
      (opened.companies[company.id]?.cash ?? 0) + cost.equipmentSale - cost.leaseSettlement,
    );
    expect(events.map((e) => e.type)).toContain("leaseTerminatedEarly");
  });

  it("閉店したあとは、客も費用も評判も動かない", () => {
    const closed = run(opened, { type: "closeStore", storeId: store.id });
    const later = advance(closed, 5, { content }).state;
    const s = later.stores[store.id];
    expect(s?.plHistory).toHaveLength(store.plHistory.length + 1);
    expect(s?.reputation).toBe(store.reputation);
    expect(
      later.companies[company.id]?.cashFlowHistory
        .slice(-4)
        .every((r) => r.cashIn === 0 && r.cashOut === 0),
    ).toBe(true);
  });
});
