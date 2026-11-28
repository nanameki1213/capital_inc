import { describe, expect, it } from "vitest";
import type { GameState, Store, TickContext } from "../contracts";
import { createInitialState } from "../initial-state";
import { deriveRng } from "../shared/random";
import { valuesOf } from "../shared/record";
import { week } from "../shared/week";
import { cafeMasterData as content, COFFEE_MACHINE, OVEN } from "../test-support/cafe-master-data";
import { progressConstruction } from "./construction";
import { startStoreConstruction } from "./opening";

function startedState(): { state: GameState; store: Store } {
  const s = createInitialState(42, content);
  const company = valuesOf(s.companies).find(
    (c) => s.holdings[c.holdingId]?.controller.kind === "player",
  );
  const property = valuesOf(s.properties).find((p) => p.listing.kind === "available");
  const brandId = company?.brandIds[0];
  if (company === undefined || property === undefined || brandId === undefined)
    throw new Error("前提がない");
  const r = startStoreConstruction(
    s,
    {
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
    },
    content,
  );
  if (!r.ok) throw new Error(r.error.kind);
  const store = valuesOf(r.state.stores).find((x) => x.companyId === company.id);
  if (store === undefined) throw new Error("店がない");
  return { state: r.state, store };
}

const ctx = (s: GameState): TickContext => ({
  content,
  rng: deriveRng(s.seed, s.week, "storeOperation"),
});

/** 週を進めながら progressConstruction だけを呼ぶ。 */
function runWeeks(s: GameState, weeks: number) {
  let current = s;
  const events = [];
  for (let i = 0; i < weeks; i++) {
    const out = progressConstruction(current, ctx(current));
    events.push(...out.events);
    current = { ...out.state, week: week(current.week + 1) };
  }
  return { state: current, events };
}

describe("progressConstruction", () => {
  const { state, store } = startedState();
  const property = state.properties[store.propertyId];
  if (property === undefined) throw new Error("物件がない");

  it("工事中の3週は、売上0・家賃あり。前金は始めた週だけ", () => {
    const after = runWeeks(state, 3).state.stores[store.id];
    expect(after?.plHistory.map((p) => [p.week, p.sales, p.sga.rent, p.sga.upfrontFee])).toEqual([
      [0, 0, property.weeklyRent, property.upfrontFee],
      [1, 0, property.weeklyRent, 0],
      [2, 0, property.weeklyRent, 0],
    ]);
    for (const pl of after?.plHistory ?? []) {
      expect(pl.sga.depreciation).toBe(0);
      expect(pl.sga.lease).toBe(0);
      expect(pl.sga.staffWages).toBe(0);
    }
  });

  it("2週目の終わりまでは工事中", () => {
    expect(runWeeks(state, 2).state.stores[store.id]?.status).toEqual({
      kind: "constructing",
      completesAt: 3,
    });
  });

  it("工事の最後の週の計算の終わりに開店する。開店の週は3", () => {
    const { state: after, events } = runWeeks(state, 3);
    const opened = after.stores[store.id];
    expect(opened?.status).toEqual({ kind: "open" });
    expect(opened?.openedAt).toBe(3);
    expect(events).toEqual([
      { type: "storeOpened", week: 3, storeId: store.id, companyId: store.companyId },
    ]);
  });

  it("開店すると、店員はデフォルトの3人・時給1,100円。買ったものの減価償却は開店の週から", () => {
    const opened = runWeeks(state, 3).state.stores[store.id];
    expect(opened?.staff).toEqual({ count: 3, hourlyWage: 1_100 });
    const oven = opened?.equipment[OVEN]?.holding;
    expect(oven?.kind === "purchased" ? oven.asset.depreciationStartsAt : "lease").toBe(3);
    expect(opened?.interior.assets.map((a) => a.depreciationStartsAt)).toEqual([3]);
    expect(opened?.exterior.assets.map((a) => a.depreciationStartsAt)).toEqual([3]);
    expect(opened?.seats.assets.map((a) => a.depreciationStartsAt)).toEqual([3]);
    // リースは出店のときに、開店の週から始まるようにしてある
    expect(opened?.equipment[COFFEE_MACHINE]?.holding).toMatchObject({
      kind: "leased",
      lease: { startedAt: 3 },
    });
  });

  it("開店したあとは、工事の記録を足さない", () => {
    const after = runWeeks(state, 5).state.stores[store.id];
    expect(after?.plHistory).toHaveLength(3);
  });

  it("開店済みの bot の店には触らない", () => {
    const after = runWeeks(state, 3).state;
    for (const s of valuesOf(state.stores).filter((x) => x.id !== store.id)) {
      expect(after.stores[s.id]).toEqual(s);
    }
  });
});
