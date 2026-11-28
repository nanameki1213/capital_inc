import { describe, expect, it } from "vitest";
import type { GameState } from "../contracts";
import { createInitialState } from "../initial-state";
import { deriveRng } from "../shared/random";
import { valuesOf } from "../shared/record";
import { week } from "../shared/week";
import { cafeMasterData as content } from "../test-support/cafe-master-data";
import { nextReputation, updateReputation } from "./reputation";
import { computeVisits } from "./visits";

const model = content.customers;

describe("nextReputation", () => {
  it("満足度に近づく。上がるのは差の8%、下がるのは差の20%", () => {
    expect(nextReputation(20, 60, 100, model)).toBeCloseTo(23.2);
    expect(nextReputation(52, 30, 100, model)).toBeCloseTo(47.6);
  });

  it("満足度が毎週60なら、10週で43、15週で49、30週で57", () => {
    let r = 20;
    const at: Record<number, number> = {};
    for (let w = 1; w <= 30; w++) {
      r = nextReputation(r, 60, 100, model);
      at[w] = r;
    }
    expect(Math.round(at[5] ?? 0)).toBe(34);
    expect(Math.round(at[10] ?? 0)).toBe(43);
    expect(Math.round(at[15] ?? 0)).toBe(49);
    expect(Math.round(at[30] ?? 0)).toBe(57);
  });

  it("客がいない週は動かない。0〜100に収まる", () => {
    expect(nextReputation(40, 90, 0, model)).toBe(40);
    expect(
      nextReputation(99.9, 100, 1, { ...model, reputation: { riseRate: 5, fallRate: 0.2 } }),
    ).toBe(100);
  });
});

describe("updateReputation", () => {
  it("その週の記録がある、開店している店だけ動かす", () => {
    const s: GameState = { ...createInitialState(42, content), week: week(4) };
    const visited = computeVisits(s, {
      content,
      rng: deriveRng(s.seed, s.week, "customerVisit"),
    }).state;
    const after = updateReputation(visited, {
      content,
      rng: deriveRng(s.seed, s.week, "reputation"),
    });
    for (const st of valuesOf(after.stores)) {
      const before = visited.stores[st.id];
      const pl = before?.plHistory.at(-1);
      if (before === undefined || pl === undefined) throw new Error("前提がない");
      expect(st.reputation).toBeCloseTo(
        nextReputation(before.reputation, pl.satisfaction.overall, pl.customers, model),
      );
    }
    // 記録のない週（客の来店を呼ばずに）では動かない
    expect(
      updateReputation(s, { content, rng: deriveRng(s.seed, s.week, "reputation") }).stores,
    ).toEqual(s.stores);
  });
});
