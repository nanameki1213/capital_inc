import { describe, expect, it } from "vitest";
import type { GameState } from "../contracts";
import { createInitialState } from "../initial-state";
import { yen } from "../shared/money";
import { deriveRng } from "../shared/random";
import { valuesOf } from "../shared/record";
import { week } from "../shared/week";
import { cafeMasterData as content } from "../test-support/cafe-master-data";
import { nextSolvency, updateSolvency } from "./solvency";

describe("nextSolvency", () => {
  it("ふつうの会社の現金がマイナスになると、猶予に入る（期限は4週後）", () => {
    expect(nextSolvency({ kind: "solvent" }, yen(-1), week(10), 4)).toEqual({
      solvency: { kind: "grace", since: 10, deadline: 14 },
      event: "cashWentNegative",
    });
    expect(nextSolvency({ kind: "solvent" }, yen(0), week(10), 4)).toEqual({
      solvency: { kind: "solvent" },
    });
  });

  it("猶予のあいだに0以上に戻れば、ふつうに戻る", () => {
    expect(
      nextSolvency({ kind: "grace", since: week(10), deadline: week(14) }, yen(0), week(12), 4),
    ).toEqual({
      solvency: { kind: "solvent" },
      event: "solvencyRecovered",
    });
  });

  it("期限の週の終わりにまだマイナスなら倒産。それより前は猶予のまま", () => {
    const grace = { kind: "grace" as const, since: week(10), deadline: week(14) };
    expect(nextSolvency(grace, yen(-1), week(13), 4)).toEqual({ solvency: grace });
    expect(nextSolvency(grace, yen(-1), week(14), 4)).toEqual({
      solvency: { kind: "bankrupt", at: 14 },
      event: "companyBankrupt",
    });
  });

  it("倒産したら、現金が戻っても倒産のまま", () => {
    expect(nextSolvency({ kind: "bankrupt", at: week(14) }, yen(1_000_000), week(20), 4)).toEqual({
      solvency: { kind: "bankrupt", at: 14 },
    });
  });
});

describe("updateSolvency", () => {
  it("会社ごとに判定し、出来事を出す", () => {
    const s = createInitialState(42, content);
    const player = valuesOf(s.companies).find(
      (c) => s.holdings[c.holdingId]?.controller.kind === "player",
    );
    if (player === undefined) throw new Error("会社がない");
    const state: GameState = {
      ...s,
      week: week(5),
      companies: { ...s.companies, [player.id]: { ...player, cash: yen(-10) } },
    };
    const out = updateSolvency(state, { content, rng: deriveRng(s.seed, s.week, "finance") });
    expect(out.state.companies[player.id]?.solvency).toEqual({
      kind: "grace",
      since: 5,
      deadline: 9,
    });
    expect(out.events).toEqual([
      { type: "cashWentNegative", week: 5, companyId: player.id, deadline: 9 },
    ]);
  });
});
