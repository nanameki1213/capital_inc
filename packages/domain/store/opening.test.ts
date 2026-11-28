import { describe, expect, it } from "vitest";
import type { GameState, Property } from "../contracts";
import { createInitialState } from "../initial-state";
import { valuesOf } from "../shared/record";
import { week } from "../shared/week";
import { cafeMasterData as content, COFFEE_MACHINE, OVEN } from "../test-support/cafe-master-data";
import { openingCost, startStoreConstruction, type StoreOpeningPlan } from "./opening";

const start = createInitialState(42, content);
const playerCompany = valuesOf(start.companies).find(
  (c) => start.holdings[c.holdingId]?.controller.kind === "player",
);
if (playerCompany === undefined) throw new Error("プレイヤーの会社がない");
const property = valuesOf(start.properties).find((p) => p.listing.kind === "available");
if (property === undefined) throw new Error("物件がない");
const brandId = playerCompany.brandIds[0];
if (brandId === undefined) throw new Error("業態がない");

const plan: StoreOpeningPlan = {
  companyId: playerCompany.id,
  propertyId: property.id,
  brandId,
  equipment: {
    [COFFEE_MACHINE]: { tier: 2, financing: "lease" },
    [OVEN]: { tier: 2, financing: "purchase" },
  },
  interiorTier: 2,
  exteriorTier: 1,
  seats: Math.min(20, property.maxSeats),
};

function open(state: GameState, p: StoreOpeningPlan = plan) {
  return startStoreConstruction(state, p, content);
}

describe("openingCost", () => {
  it("前金 + 買うもの（設備・内装・外装・席）。リースは工事代に入らない", () => {
    const cost = openingCost(plan, property, content);
    const construction = 450_000 + 1_500_000 + 200_000 + plan.seats * 30_000; // オーブン標準 + 内装標準 + 外装最低限 + 席
    expect(cost.upfrontFee).toBe(property.upfrontFee);
    expect(cost.construction).toBe(construction);
    expect(cost.total).toBe(property.upfrontFee + construction);
    expect(cost.weeklyLease).toBe(9_500); // コーヒーの機械（標準）のリース
  });
});

describe("startStoreConstruction", () => {
  it("工事中の店を作り、前金と工事代を引き、物件を埋める", () => {
    const result = open(start);
    if (!result.ok) throw new Error(result.error.kind);
    const cost = openingCost(plan, property, content);
    const store = valuesOf(result.state.stores).find((s) => s.companyId === playerCompany.id);
    expect(store?.status).toEqual({ kind: "constructing", completesAt: 3 });
    expect(store?.openedAt).toBeNull();
    expect(result.state.companies[playerCompany.id]?.cash).toBe(6_000_000 - cost.total);
    expect(result.state.properties[property.id]?.listing).toEqual({
      kind: "occupied",
      storeId: store?.id,
    });
    expect(result.events).toEqual([
      {
        type: "storeConstructionStarted",
        week: 0,
        storeId: store?.id,
        companyId: playerCompany.id,
      },
    ]);
  });

  it("買った設備は工事中は減価償却が始まらず、リースは開店の週から2年", () => {
    const result = open(start);
    if (!result.ok) throw new Error(result.error.kind);
    const store = valuesOf(result.state.stores).find((s) => s.companyId === playerCompany.id);
    expect(store?.equipment[OVEN]?.holding).toEqual({
      kind: "purchased",
      asset: { acquisitionCost: 450_000, depreciatedTotal: 0, depreciationStartsAt: null },
    });
    expect(store?.equipment[COFFEE_MACHINE]?.holding).toEqual({
      kind: "leased",
      lease: {
        weeklyPayment: 9_500,
        originalWeeklyPayment: 9_500,
        startedAt: 3,
        endsAt: 107,
        renewals: 0,
      },
    });
    expect(store?.seats).toEqual({
      count: plan.seats,
      assets: [
        { acquisitionCost: plan.seats * 30_000, depreciatedTotal: 0, depreciationStartsAt: null },
      ],
    });
    expect(store?.staff).toEqual({ count: 0, hourlyWage: 0 });
    expect(store?.priceLevel).toBe(100);
    expect(store?.reputation).toBe(10);
  });

  it("引数の状態を書き換えない", () => {
    const before = JSON.stringify(start);
    open(start);
    expect(JSON.stringify(start)).toBe(before);
  });

  it("お金が足りなければ出店できない", () => {
    const poor: GameState = {
      ...start,
      companies: {
        ...start.companies,
        [playerCompany.id]: { ...playerCompany, cash: 1_000 as never },
      },
    };
    const result = open(poor);
    expect(result).toEqual({
      ok: false,
      error: {
        kind: "insufficientCash",
        required: openingCost(plan, property, content).total,
        available: 1_000,
      },
    });
  });

  it("ちょうど払える額なら出店できる", () => {
    const total = openingCost(plan, property, content).total;
    const exact: GameState = {
      ...start,
      companies: { ...start.companies, [playerCompany.id]: { ...playerCompany, cash: total } },
    };
    const result = open(exact);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.state.companies[playerCompany.id]?.cash).toBe(0);
  });

  it("同じ物件には2回出せない。別の物件なら同じ週にもう1店出せる", () => {
    const first = open(start);
    if (!first.ok) throw new Error(first.error.kind);
    expect(open(first.state)).toEqual({ ok: false, error: { kind: "propertyUnavailable" } });
    const other = valuesOf(first.state.properties).find((p) => p.listing.kind === "available");
    if (other === undefined) throw new Error("物件がない");
    const rich: GameState = {
      ...first.state,
      companies: {
        ...first.state.companies,
        [playerCompany.id]: { ...playerCompany, cash: 10_000_000 as never },
      },
    };
    const second = open(rich, { ...plan, propertyId: other.id, seats: 1 });
    expect(second.ok).toBe(true);
  });

  it("期限が来た物件には出せない", () => {
    const expiresAt = property.listing.kind === "available" ? property.listing.expiresAt : week(0);
    const late: GameState = { ...start, week: expiresAt };
    expect(open(late)).toEqual({ ok: false, error: { kind: "propertyUnavailable" } });
  });

  it("bot の店がある物件には出せない", () => {
    const botProperty = valuesOf(start.properties).find(
      (p: Property) => p.listing.kind === "occupied",
    );
    if (botProperty === undefined) throw new Error("bot の物件がない");
    expect(open(start, { ...plan, propertyId: botProperty.id })).toEqual({
      ok: false,
      error: { kind: "propertyUnavailable" },
    });
  });

  it("設備の種類が業態と合わなければ出せない（足りない・多すぎる）", () => {
    const missing = {
      ...plan,
      equipment: { [OVEN]: { tier: 1, financing: "purchase" } },
    } as StoreOpeningPlan;
    expect(open(start, missing)).toEqual({
      ok: false,
      error: { kind: "outOfRange", field: "equipment" },
    });
    const extra = {
      ...plan,
      equipment: { ...plan.equipment, fryer: { tier: 1, financing: "purchase" } },
    } as StoreOpeningPlan;
    expect(open(start, extra)).toEqual({
      ok: false,
      error: { kind: "outOfRange", field: "equipment" },
    });
  });

  it("席は1以上、物件の広さ以下の整数", () => {
    for (const seats of [0, property.maxSeats + 1, 1.5]) {
      expect(open(start, { ...plan, seats })).toEqual({
        ok: false,
        error: { kind: "outOfRange", field: "seats" },
      });
    }
    expect(open(start, { ...plan, seats: property.maxSeats }).ok).toBe(true);
  });

  it("ほかの会社の業態や、ない会社では出せない", () => {
    const botBrand = valuesOf(start.brands).find((b) => b.companyId !== playerCompany.id);
    if (botBrand === undefined) throw new Error("bot の業態がない");
    expect(open(start, { ...plan, brandId: botBrand.id })).toEqual({
      ok: false,
      error: { kind: "notFound", id: botBrand.id },
    });
    expect(open(start, { ...plan, companyId: "company-999" as never })).toEqual({
      ok: false,
      error: { kind: "notFound", id: "company-999" },
    });
  });

  it("倒産した会社は出店できない", () => {
    const bankrupt: GameState = {
      ...start,
      companies: {
        ...start.companies,
        [playerCompany.id]: { ...playerCompany, solvency: { kind: "bankrupt", at: week(0) } },
      },
    };
    expect(open(bankrupt)).toEqual({ ok: false, error: { kind: "bankrupt" } });
  });
});
