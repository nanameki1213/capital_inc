import { describe, expect, it } from "vitest";
import type { GameState, Manager, Store } from "../contracts";
import { createInitialState } from "../initial-state";
import { yen } from "../shared/money";
import { deriveRng } from "../shared/random";
import { valuesOf } from "../shared/record";
import { week } from "../shared/week";
import { cafeMasterData as content } from "../test-support/cafe-master-data";
import { dismissalShock, moraleTarget, nextMorale, updateMorale, wageEffect } from "./morale";

const rules = content.rules.morale;
const base = createInitialState(42, content);
const store = valuesOf(base.stores).sort((a, b) => a.id.localeCompare(b.id))[0] as Store; // bot の開店済みの店
const manager = (leadership: number, weeks = 0) =>
  ({ abilities: { operations: 50, coaching: 50, leadership }, weeksAsManager: weeks }) as Manager; // テストで使う欄だけ

describe("時給の効き", () => {
  it("上げるほど鈍る：1.3倍で+15.8、1.5倍で+20.3、2倍で+24.1", () => {
    expect(wageEffect(1, rules)).toBe(0);
    expect(wageEffect(1.3, rules)).toBeCloseTo(15.8, 1);
    expect(wageEffect(1.5, rules)).toBeCloseTo(20.3, 1);
    expect(wageEffect(2, rules)).toBeCloseTo(24.1, 1);
  });
  it("下げるとまっすぐ下がる：0.9倍で−10、0.8倍で−20", () => {
    expect(wageEffect(0.9, rules)).toBeCloseTo(-10);
    expect(wageEffect(0.8, rules)).toBeCloseTo(-20);
  });
});

describe("近づく先", () => {
  it("相場の時給で店長なしなら60。店長の人をまとめる力80で+8", () => {
    expect(moraleTarget(store, undefined, 1_100, content)).toBe(60);
    expect(moraleTarget(store, manager(80), 1_100, content)).toBeCloseTo(68);
  });
  it("0〜100に収まる", () => {
    const rich = { ...store, staff: { ...store.staff, hourlyWage: yen(2_200) } };
    // 相場の2倍・人をまとめる力100で、60 ＋ 24.1 ＋ 10 ＝ 94.1
    expect(moraleTarget(rich, manager(100), 1_100, content)).toBeCloseTo(94.1, 1);
    const strong = {
      ...content,
      rules: { ...content.rules, morale: { ...rules, wageBonusMax: 100 } },
    };
    expect(moraleTarget(rich, manager(100), 1_100, strong)).toBe(100);
    const poor = { ...store, staff: { ...store.staff, hourlyWage: yen(100) } };
    expect(moraleTarget(poor, undefined, 1_100, content)).toBe(0);
  });
});

describe("nextMorale", () => {
  it("差の25%ずつ近づく", () => {
    expect(nextMorale(40, 60, rules)).toBe(45);
    expect(nextMorale(80, 60, rules)).toBe(75);
  });
  it("人数を減らして約13下がっても、4〜5週でだいたい戻る", () => {
    let m = 60 - 40 / 3;
    for (let i = 0; i < 5; i++) m = nextMorale(m, 60, rules);
    expect(60 - m).toBeLessThan(4);
  });
});

describe("dismissalShock", () => {
  it("雇ってすぐなら5、20週なら15、40週以上は25で頭打ち", () => {
    expect(dismissalShock(manager(50, 0), rules)).toBe(5);
    expect(dismissalShock(manager(50, 20), rules)).toBe(15);
    expect(dismissalShock(manager(50, 40), rules)).toBe(25);
    expect(dismissalShock(manager(50, 100), rules)).toBe(25);
  });
});

describe("updateMorale", () => {
  it("開店している店だけ、1週分動かす", () => {
    const s: GameState = {
      ...base,
      stores: {
        ...base.stores,
        [store.id]: { ...store, morale: 40 },
      },
    };
    const after = updateMorale(s, { content, rng: deriveRng(s.seed, s.week, "staff") });
    expect(after.stores[store.id]?.morale).toBe(45);
    const constructing: GameState = {
      ...s,
      stores: {
        ...s.stores,
        [store.id]: {
          ...store,
          morale: 40,
          status: { kind: "constructing", completesAt: week(3) },
        },
      },
    };
    expect(
      updateMorale(constructing, { content, rng: deriveRng(s.seed, s.week, "staff") }).stores[
        store.id
      ]?.morale,
    ).toBe(40);
  });
});
