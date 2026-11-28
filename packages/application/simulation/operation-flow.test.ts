// 出店してから営業が回るまでを、tick で通して確かめる（#51、#52）。
import { createInitialState, netProfit, valuesOf } from "@capital-inc/domain";
import { cafeMasterData as content, COFFEE_MACHINE, OVEN } from "@capital-inc/domain/test-support";
import { describe, expect, it } from "vitest";
import { applyCommand } from "../commands";
import { advance } from "./tick";

const start = createInitialState(42, content);
const company = valuesOf(start.companies).find(
  (c) => start.holdings[c.holdingId]?.controller.kind === "player",
);
const property = valuesOf(start.properties).find((p) => p.listing.kind === "available");
const brandId = company?.brandIds[0];
if (company === undefined || property === undefined || brandId === undefined)
  throw new Error("前提がない");

const opened = applyCommand(
  start,
  {
    type: "openStore",
    companyId: company.id,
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
if (!opened.ok) throw new Error(opened.error.kind);
const { state: after } = advance(opened.state, 20, { content });
const store = valuesOf(after.stores).find((s) => s.companyId === company.id);

describe("出店から20週", () => {
  it("開店の週（3）から客が来て、売上が立つ", () => {
    const week3 = store?.plHistory.find((p) => p.week === 3);
    expect(week3?.customers).toBeGreaterThan(0);
    expect(week3?.sales).toBeGreaterThan(0);
    expect(store?.plHistory.map((p) => p.week)).toEqual(Array.from({ length: 20 }, (_, i) => i));
  });

  it("開店してからは、減価償却費と人件費がかかる", () => {
    const week3 = store?.plHistory.find((p) => p.week === 3);
    expect(week3?.sga.depreciation).toBeGreaterThan(0);
    expect(week3?.sga.staffWages).toBe(154_000); // 2人 × 1,100円 × 70時間（#75）
  });

  it("bot の最初の店も、毎週売上と費用を記録する（撤退した店は、撤退した週まで）", () => {
    // 途中で bot が出した店と、撤退（#74）は、記録の週数が変わる。最初の店だけを見る
    for (const s of valuesOf(after.stores).filter(
      (x) => x.companyId !== company.id && x.openedAt === 0,
    )) {
      const weeks = s.plHistory.map((p) => p.week);
      expect(weeks).toEqual(Array.from({ length: weeks.length }, (_, i) => i));
      const open = s.status.kind === "closed" ? s.plHistory.slice(0, -1) : s.plHistory;
      expect(open.every((p) => p.sales > 0)).toBe(true);
      if (s.status.kind === "open") expect(weeks).toHaveLength(20);
    }
  });

  it("どの会社も、現金と CF の記録が合う", () => {
    for (const c of valuesOf(after.companies)) {
      const first = start.companies[c.id]?.cash ?? 0;
      let cash = first;
      for (const r of c.cashFlowHistory) {
        cash = cash + r.cashIn - r.cashOut;
        expect(r.endingCash).toBe(cash);
      }
      expect(c.cash).toBe(cash);
    }
  });

  it("純利益は店舗損益計算書の各行から計算できる（参考：週ごとの値を出しておく）", () => {
    const profits = store?.plHistory.map(netProfit) ?? [];
    expect(profits).toHaveLength(20);
  });
});
