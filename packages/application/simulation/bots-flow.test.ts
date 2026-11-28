// bot が Command を通して動くことを、tick で通して確かめる（#74）。
import { createInitialState, valuesOf } from "@capital-inc/domain";
import { cafeMasterData as content } from "@capital-inc/domain/test-support";
import { describe, expect, it } from "vitest";
import { advance } from "./tick";

describe("bot（40週）", () => {
  const { state, events } = advance(createInitialState(42, content), 40, { content });

  it("bot の店には店長がいて、店員の人数を任せている", () => {
    for (const s of valuesOf(state.stores).filter((x) => x.status.kind === "open")) {
      expect(s.managerId).not.toBeNull();
      expect(
        valuesOf(state.delegations).some(
          (d) => d.scope.storeId === s.id && d.duties.includes("staffCount"),
        ),
      ).toBe(true);
    }
  });

  it("bot の価格は、性格の幅に収まる", () => {
    // 工事中の店は価格を変えられないので、開店している店だけを見る
    for (const s of valuesOf(state.stores).filter((x) => x.status.kind === "open")) {
      const holding = state.holdings[state.companies[s.companyId]?.holdingId ?? ("" as never)];
      if (holding?.controller.kind !== "bot") continue;
      const p = content.bots.personalities[holding.controller.personalityId];
      expect(s.priceLevel).toBeGreaterThanOrEqual(p?.priceRange.min ?? 0);
      expect(s.priceLevel).toBeLessThanOrEqual(p?.priceRange.max ?? 0);
    }
  });

  it("bot の出来事は、プレイヤーと同じ種類で出る", () => {
    const types = new Set(events.map((e) => e.type));
    expect(types.has("managerAppointed")).toBe(true);
  });

  it("同じシードなら同じ結果になる", () => {
    expect(advance(createInitialState(42, content), 40, { content }).state).toEqual(state);
  });
});
