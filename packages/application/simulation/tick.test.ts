import { nextFloat, week, type GameState } from "@capital-inc/domain";
import { describe, expect, it } from "vitest";
import type { NamedSystem } from "./systems";
import { emptyContent, emptyState } from "./test-fixtures";
import { advance, runSystems, tick } from "./tick";

const ctx = { content: emptyContent };
const start: GameState = emptyState();

describe("tick", () => {
  it("週を1つ進める", () => {
    expect(tick(start, ctx).state.week).toBe(1);
  });

  it("引数の状態を書き換えない", () => {
    const frozen = Object.freeze({ ...start });
    tick(frozen, ctx);
    expect(frozen.week).toBe(0);
  });
});

describe("runSystems", () => {
  it("決めた順に呼び、前の system の結果を次に渡す", () => {
    const calls: string[] = [];
    const record = (name: string): NamedSystem => ({
      name,
      run: (state) => {
        calls.push(`${name}@${String(state.nextIdSeq)}`);
        return { state: { ...state, nextIdSeq: state.nextIdSeq + 10 }, events: [] };
      },
    });
    const result = runSystems([record("a"), record("b"), record("c")], start, ctx);
    expect(calls).toEqual(["a@1", "b@11", "c@21"]);
    expect(result.state.nextIdSeq).toBe(31);
  });

  it("system ごとに、シード・週・名前で決まる乱数を渡す", () => {
    const drawn: Record<string, number> = {};
    const probe = (name: string): NamedSystem => ({
      name,
      run: (state, c) => {
        drawn[`${name}@${String(state.week)}`] = nextFloat(c.rng).value;
        return { state, events: [] };
      },
    });
    const systems = [probe("a"), probe("b")];
    runSystems(systems, start, ctx);
    const again = { ...drawn };
    runSystems(systems, start, ctx);
    expect(drawn).toEqual(again);
    expect(drawn["a@0"]).not.toBe(drawn["b@0"]);

    // system を前に足しても、もとの system の乱数は変わらない
    runSystems([probe("new"), ...systems], start, ctx);
    expect(drawn["a@0"]).toBe(again["a@0"]);

    // 週が変われば変わる
    runSystems(systems, { ...start, week: week(1) }, ctx);
    expect(drawn["a@1"]).not.toBe(drawn["a@0"]);
  });
});

describe("advance", () => {
  it("n 週進めると、tick を n 回呼んだのと同じになる", () => {
    let byTick = start;
    for (let i = 0; i < 30; i++) byTick = tick(byTick, ctx).state;
    expect(advance(start, 30, ctx).state).toEqual(byTick);
  });

  it("保存して読み込んでも、同じ続きになる", () => {
    const half = advance(start, 15, ctx).state;
    const restored = JSON.parse(JSON.stringify(half)) as GameState; // 保存データの読み戻しをまねる
    expect(advance(restored, 15, ctx).state).toEqual(advance(start, 30, ctx).state);
  });

  it("0 週なら何も変わらない", () => {
    expect(advance(start, 0, ctx)).toEqual({ state: start, events: [] });
  });

  it("負の数や小数は受け付けない", () => {
    expect(() => advance(start, -1, ctx)).toThrow(RangeError);
    expect(() => advance(start, 1.5, ctx)).toThrow(RangeError);
  });
});
