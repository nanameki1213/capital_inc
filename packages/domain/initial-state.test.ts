import { describe, expect, it } from "vitest";
import type { GameState } from "./contracts";
import { createInitialState } from "./initial-state";
import { valuesOf } from "./shared/record";
import { cafeMasterData as content } from "./test-support/cafe-master-data";

const state = createInitialState(42, content);

describe("createInitialState", () => {
  it("同じシードなら同じ状態、違うシードなら違う物件になる", () => {
    expect(createInitialState(42, content)).toEqual(state);
    expect(createInitialState(43, content).properties).not.toEqual(state.properties);
  });

  it("JSON にして戻しても同じ（そのまま保存できる）", () => {
    expect(JSON.parse(JSON.stringify(state)) as GameState).toEqual(state);
  });

  it("週0、セーブの版1", () => {
    expect(state.week).toBe(0);
    expect(state.saveVersion).toBe(1);
  });

  it("プレイヤーは、ホールディングス1つ・会社1つ・カフェ1つ。現金600万円、店はない", () => {
    const holding = state.holdings[state.playerHoldingId];
    expect(holding?.controller).toEqual({ kind: "player" });
    expect(holding?.companyIds).toHaveLength(1);
    const company = state.companies[holding?.companyIds[0] ?? ("" as never)];
    expect(company?.cash).toBe(6_000_000);
    expect(company?.brandIds).toHaveLength(1);
    expect(state.brands[company?.brandIds[0] ?? ("" as never)]?.formatId).toBe("cafe");
    expect(valuesOf(state.stores).filter((s) => s.companyId === company?.id)).toHaveLength(0);
  });

  it("bot はカフェの会社3社で、店は2・1・1店。どれも週0に開店済み", () => {
    const bots = valuesOf(state.holdings).filter((h) => h.controller.kind === "bot");
    expect(bots).toHaveLength(3);
    const storeCounts = bots.map(
      (h) => valuesOf(state.stores).filter((s) => h.companyIds.includes(s.companyId)).length,
    );
    expect(storeCounts).toEqual([2, 1, 1]);
    for (const store of valuesOf(state.stores)) {
      expect(store.status).toEqual({ kind: "open" });
      expect(store.openedAt).toBe(0);
      expect(state.properties[store.propertyId]?.listing).toEqual({
        kind: "occupied",
        storeId: store.id,
      });
      expect(store.staff).toEqual({ count: 3, hourlyWage: 1_100 });
    }
  });

  it("bot の店は、性格ごとの段階・価格・評判で始まる", () => {
    const premium = valuesOf(state.companies).find((c) => c.name === "喫茶モリノ");
    const store = valuesOf(state.stores).find((s) => s.companyId === premium?.id);
    expect(store?.interior.tier).toBe(3);
    expect(store?.priceLevel).toBe(115);
    expect(store?.reputation).toBe(55);
    for (const slot of valuesOf(store?.equipment ?? {})) expect(slot.tier).toBe(3);
  });

  it("地図には、店のない物件が6件。期限は1〜3週でばらける", () => {
    const available = valuesOf(state.properties).filter((p) => p.listing.kind === "available");
    expect(available).toHaveLength(6);
    for (const p of available) {
      if (p.listing.kind === "available") {
        expect(p.listing.expiresAt).toBeGreaterThanOrEqual(1);
        expect(p.listing.expiresAt).toBeLessThanOrEqual(3);
      }
    }
  });

  it("ID はすべて違う", () => {
    const ids = [
      ...Object.keys(state.holdings),
      ...Object.keys(state.companies),
      ...Object.keys(state.brands),
      ...Object.keys(state.stores),
      ...Object.keys(state.towns),
      ...Object.keys(state.properties),
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });
});
