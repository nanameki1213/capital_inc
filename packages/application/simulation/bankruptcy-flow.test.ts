// 猶予と倒産を、tick で通して確かめる（#76）。
import { createInitialState, valuesOf, yen, type GameState } from "@capital-inc/domain";
import { cafeMasterData as content, COFFEE_MACHINE, OVEN } from "@capital-inc/domain/test-support";
import { describe, expect, it } from "vitest";
import { applyCommand } from "../commands";
import { advance, tick } from "./tick";

const start = createInitialState(42, content);
const company = valuesOf(start.companies).find(
  (c) => start.holdings[c.holdingId]?.controller.kind === "player",
);
const property = valuesOf(start.properties).find((p) => p.listing.kind === "available");
const brandId = company?.brandIds[0];
if (company === undefined || property === undefined || brandId === undefined)
  throw new Error("前提がない");
const playerId = company.id;
const propertyId = property.id;
const brand = brandId;

/** 出店して開店させ、現金を大きくマイナスにした状態（立て直せない）。 */
function broke(): GameState {
  const r = applyCommand(
    start,
    {
      type: "openStore",
      companyId: playerId,
      propertyId,
      brandId: brand,
      equipment: {
        [COFFEE_MACHINE]: { tier: 1, financing: "purchase" },
        [OVEN]: { tier: 1, financing: "purchase" },
      },
      interiorTier: 1,
      exteriorTier: 1,
      seats: 10,
    },
    { content },
  );
  if (!r.ok) throw new Error(r.error.kind);
  const opened = advance(r.state, 4, { content }).state;
  const c = opened.companies[playerId];
  if (c === undefined) throw new Error("会社がない");
  return {
    ...opened,
    companies: { ...opened.companies, [playerId]: { ...c, cash: yen(-50_000_000) } },
  };
}

describe("倒産", () => {
  it("現金がマイナスで猶予に入り、4週たってもマイナスなら倒産する", () => {
    const s0 = broke();
    const w0 = s0.week;
    const first = tick(s0, { content });
    expect(first.state.companies[company.id]?.solvency).toEqual({
      kind: "grace",
      since: w0,
      deadline: w0 + 4,
    });
    expect(first.events.map((e) => e.type)).toContain("cashWentNegative");
    const { state, events } = advance(first.state, 4, { content });
    expect(state.companies[company.id]?.solvency).toEqual({ kind: "bankrupt", at: w0 + 4 });
    expect(events.map((e) => e.type)).toContain("companyBankrupt");
  });

  it("倒産した次の週に、その会社の店はすべて閉まり、操作は受け付けない", () => {
    const bankrupt = advance(broke(), 5, { content }).state;
    const store = valuesOf(bankrupt.stores).find((s) => s.companyId === company.id);
    if (store === undefined) throw new Error("店がない");
    expect(store.status.kind).toBe("open");
    const next = tick(bankrupt, { content });
    expect(next.state.stores[store.id]?.status).toEqual({ kind: "closed", at: bankrupt.week });
    expect(next.events).toContainEqual({
      type: "storeClosed",
      week: bankrupt.week,
      storeId: store.id,
      companyId: company.id,
    });
    expect(
      applyCommand(
        next.state,
        { type: "setPriceLevel", storeId: store.id, priceLevel: 100 },
        { content },
      ),
    ).toEqual({
      ok: false,
      error: { kind: "bankrupt" },
    });
  });

  it("猶予のあいだに0以上に戻せば、ふつうに戻る", () => {
    const s0 = broke();
    const graced = tick(s0, { content }).state;
    const c = graced.companies[company.id];
    if (c === undefined) throw new Error("会社がない");
    const rescued: GameState = {
      ...graced,
      companies: { ...graced.companies, [company.id]: { ...c, cash: yen(10_000_000) } },
    };
    const after = tick(rescued, { content });
    expect(after.state.companies[company.id]?.solvency).toEqual({ kind: "solvent" });
    expect(after.events.map((e) => e.type)).toContain("solvencyRecovered");
  });
});
