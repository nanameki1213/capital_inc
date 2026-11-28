import { describe, expect, it } from "vitest";
import type { GameState, Manager, ManagerId } from "../contracts";
import { createInitialState } from "../initial-state";
import { yen } from "../shared/money";
import { deriveRng } from "../shared/random";
import { valuesOf } from "../shared/record";
import { week } from "../shared/week";
import { cafeMasterData as content } from "../test-support/cafe-master-data";
import { settleWeek } from "./settlement";

describe("settleWeek", () => {
  it("どの店にも置かれていない店長の給料は、会社の現金から払い、CF の出ていく現金に入る（#63）", () => {
    const s = createInitialState(42, content);
    const company = valuesOf(s.companies).find(
      (c) => s.holdings[c.holdingId]?.controller.kind === "player",
    );
    if (company === undefined) throw new Error("会社がない");
    const id = "manager-1" as ManagerId;
    const idle = { id, companyId: company.id, storeId: null, weeklySalary: yen(80_000) } as Manager; // テストで使う欄だけ
    const state: GameState = { ...s, week: week(0), managers: { [id]: idle } };
    const after = settleWeek(state, { content, rng: deriveRng(s.seed, s.week, "finance") }).state
      .companies[company.id];
    expect(after?.cash).toBe(company.cash - 80_000);
    expect(after?.cashFlowHistory.at(-1)).toMatchObject({ cashIn: 0, cashOut: 80_000 });
  });
});
