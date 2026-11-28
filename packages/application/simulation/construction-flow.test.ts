// 出店 → 3週の工事 → 開店、を tick と applyCommand で通して確かめる（#45〜#47）。
import { createInitialState, netProfit, valuesOf, type GameState } from "@capital-inc/domain";
import { cafeMasterData as content, COFFEE_MACHINE, OVEN } from "@capital-inc/domain/test-support";
import { describe, expect, it } from "vitest";
import { applyCommand } from "../commands";
import { advance } from "./tick";

const start = createInitialState(42, content);
const company = valuesOf(start.companies).find(
  (c) => start.holdings[c.holdingId]?.controller.kind === "player",
);
if (company === undefined) throw new Error("プレイヤーの会社がない");
const playerId = company.id;

function openFirstStore(state: GameState): GameState {
  const property = valuesOf(state.properties).find((p) => p.listing.kind === "available");
  const brandId = company?.brandIds[0];
  if (property === undefined || brandId === undefined) throw new Error("前提がない");
  const result = applyCommand(
    state,
    {
      type: "openStore",
      companyId: playerId,
      propertyId: property.id,
      brandId,
      equipment: {
        [COFFEE_MACHINE]: { tier: 2, financing: "purchase" },
        [OVEN]: { tier: 2, financing: "purchase" },
      },
      interiorTier: 2,
      exteriorTier: 2,
      seats: Math.min(24, property.maxSeats),
    },
    { content },
  );
  if (!result.ok) throw new Error(result.error.kind);
  return result.state;
}

describe("出店から開店まで", () => {
  const afterCommand = openFirstStore(start);
  const { state: after, events } = advance(afterCommand, 3, { content });
  const store = valuesOf(after.stores).find((s) => s.companyId === playerId);
  const property = store === undefined ? undefined : after.properties[store.propertyId];
  if (store === undefined || property === undefined) throw new Error("店がない");

  it("3週で開店し、週3から営業できる", () => {
    expect(after.week).toBe(3);
    expect(store.status).toEqual({ kind: "open" });
    expect(store.openedAt).toBe(3);
    expect(events.filter((e) => e.type === "storeOpened")).toHaveLength(1);
  });

  it("工事中の純利益は、週0が −(家賃 + 前金)、週1と週2が −家賃", () => {
    expect(store.plHistory.map(netProfit)).toEqual([
      0 - (property.weeklyRent + property.upfrontFee),
      0 - property.weeklyRent,
      0 - property.weeklyRent,
    ]);
  });

  it("現金は、出店で前金と工事代、工事中は毎週の家賃だけ減る", () => {
    const paidAtOpening = 6_000_000 - (afterCommand.companies[playerId]?.cash ?? 0);
    expect(after.companies[playerId]?.cash).toBe(
      6_000_000 - paidAtOpening - 3 * property.weeklyRent,
    );
  });

  it("CF：週0の出ていく現金は家賃 + 前金 + 工事代。週1と週2は家賃だけ", () => {
    const paidAtOpening = 6_000_000 - (afterCommand.companies[playerId]?.cash ?? 0);
    const cf = after.companies[playerId]?.cashFlowHistory ?? [];
    expect(cf.map((r) => [r.week, r.cashIn, r.cashOut])).toEqual([
      [0, 0, property.weeklyRent + paidAtOpening],
      [1, 0, property.weeklyRent],
      [2, 0, property.weeklyRent],
    ]);
    // 前の週の現金 − 出ていく現金 + 入ってくる現金 ＝ その週の終わりの現金
    let cash = 6_000_000;
    for (const r of cf) {
      cash = cash + r.cashIn - r.cashOut;
      expect(r.endingCash).toBe(cash);
    }
  });

  it("店のない会社にも、毎週 CF の記録が残る", () => {
    const bot = valuesOf(after.companies).find((c) => c.id !== playerId);
    expect(bot?.cashFlowHistory.map((r) => r.week)).toEqual([0, 1, 2]);
  });

  it("同じシード・同じ操作なら、同じ結果になる", () => {
    expect(advance(openFirstStore(createInitialState(42, content)), 3, { content }).state).toEqual(
      after,
    );
  });
});
