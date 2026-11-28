import { advance, applyCommand, type Command } from "@capital-inc/application";
import {
  createInitialState,
  valuesOf,
  yen,
  type GameEvent,
  type GameState,
  type PropertyId,
  type StoreId,
} from "@capital-inc/domain";
import { cafeMasterData as content, COFFEE_MACHINE, OVEN } from "@capital-inc/domain/test-support";
import { describe, expect, it } from "vitest";
import { percent, signedYen, yenExact, yenShort } from "./format";
import { presentGameOver } from "./game-over";
import { presentHeader } from "./header";
import { presentManagers } from "./managers";
import { presentMap } from "./map";
import { presentOpeningCost, presentOpeningPlan } from "./opening";
import { presentStoreDetail } from "./store-detail";
import { presentStorePl } from "./store-pl";
import { presentWeekResult } from "./week-result";

const run = (state: GameState, cmd: Command): GameState => {
  const r = applyCommand(state, cmd, { content });
  if (!r.ok) throw new Error(`${cmd.type}: ${r.error.kind}`);
  return r.state;
};
const start = createInitialState(42, content);
const company = valuesOf(start.companies).find(
  (c) => start.holdings[c.holdingId]?.controller.kind === "player",
);
const property = valuesOf(start.properties)
  .filter((p) => p.listing.kind === "available" && p.locationKindId === "shoppingStreet")
  .sort((a, b) => a.id.localeCompare(b.id))[0];
if (company === undefined || property === undefined) throw new Error("前提がない");
const playerId = company.id;
const brandId = company.brandIds[0];
if (brandId === undefined) throw new Error("業態がない");
const plan = {
  companyId: playerId,
  propertyId: property.id,
  brandId,
  equipment: {
    [COFFEE_MACHINE]: { tier: 2 as const, financing: "purchase" as const },
    [OVEN]: { tier: 2 as const, financing: "purchase" as const },
  },
  interiorTier: 2 as const,
  exteriorTier: 2 as const,
  seats: 24,
};
const opened = run(start, { type: "openStore", ...plan });
const storeId = valuesOf(opened.stores).find((s) => s.companyId === playerId)?.id as StoreId;
const after10 = advance(opened, 10, { content });

describe("format", () => {
  it("お金の表示", () => {
    expect(yenExact(1_234_567)).toBe("1,234,567円");
    expect(yenExact(-58_000)).toBe("−58,000円");
    expect(yenShort(9_800)).toBe("9,800円");
    expect(yenShort(583_000)).toBe("58.3万円");
    expect(yenShort(12_340_000)).toBe("1,234万円");
    expect(yenShort(123_000_000)).toBe("1.23億円");
    expect(yenShort(-583_000)).toBe("−58.3万円");
    expect(signedYen(12_000)).toBe("+12,000円");
    expect(signedYen(-3_500)).toBe("−3,500円");
    expect(percent(0.251)).toBe("25.1%");
  });
});

describe("presentHeader", () => {
  it("週・現金・店の数。猶予のときは「あと何週」", () => {
    const h = presentHeader(after10.state);
    expect(h.week).toBe(10);
    expect(h.weekLabel).toBe("第11週");
    expect(h.storeCount).toBe(1);
    expect(h.warning).toBeNull();
    const c = after10.state.companies[playerId];
    if (c === undefined) throw new Error("会社がない");
    const graced: GameState = {
      ...after10.state,
      companies: {
        ...after10.state.companies,
        [playerId]: {
          ...c,
          solvency: {
            kind: "grace",
            since: after10.state.week,
            deadline: (after10.state.week + 4) as never,
          },
        },
      },
    };
    expect(presentHeader(graced).warning).toEqual({
      kind: "grace",
      weeksLeft: 4,
      text: "現金がマイナスです。あと4週で倒産します",
    });
  });
});

describe("presentWeekResult", () => {
  it("全店舗の集計の売上・純利益・CF と、先週との差", () => {
    const { state, events } = advance(after10.state, 1, { content });
    const v = presentWeekResult(state, content, events);
    const pl = state.stores[storeId]?.plHistory.find((x) => x.week === 10);
    expect(v.week).toBe(10);
    expect(v.sales.value).toBe(pl?.sales);
    expect(v.sales.change).not.toBeNull();
    const cf = state.companies[playerId]?.cashFlowHistory.at(-1);
    expect(v.cashFlow.value).toBe((cf?.cashIn ?? 0) - (cf?.cashOut ?? 0));
  });

  it("出店・開店・競合の値下げをお知らせにする。自分の店の人数の変更などは出さない", () => {
    const first = advance(opened, 3, { content });
    const v = presentWeekResult(first.state, content, first.events);
    expect(v.notices.some((n) => n.kind === "own" && n.text.includes("開店しました"))).toBe(true);
    const rivalStore = valuesOf(start.stores).find((s) => s.companyId !== playerId);
    if (rivalStore === undefined) throw new Error("競合がない");
    const events: GameEvent[] = [
      {
        type: "priceLevelChanged",
        week: 0 as never,
        storeId: rivalStore.id,
        from: 100,
        to: 95,
        by: "owner",
      },
      { type: "staffCountChanged", week: 0 as never, storeId, from: 2, to: 3, by: "owner" },
    ];
    const notices = presentWeekResult({ ...start, week: 1 as never }, content, events).notices;
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ kind: "rival", storeId: rivalStore.id });
    expect(notices[0]?.text).toContain("値下げしました（価格 95.0%）");
  });
});

describe("presentMap", () => {
  const map = presentMap(opened, content);

  it("すべての物件を、奥から手前（x ＋ y の小さい順）に並べる", () => {
    expect(map.width).toBe(20);
    expect(map.height).toBe(12);
    expect(map.lots).toHaveLength(Object.keys(opened.properties).length);
    for (let i = 1; i < map.lots.length; i++) {
      expect((map.lots[i]?.depth ?? 0) >= (map.lots[i - 1]?.depth ?? 0)).toBe(true);
    }
  });

  it("すべてのマスの地面と、駅の建物（2 × 2）を返す（#79）", () => {
    expect(map.tiles).toHaveLength(20 * 12);
    expect(map.tiles.find((t) => t.x === 0 && t.y === 6)?.ground).toBe("road");
    expect(map.tiles.find((t) => t.x === 9 && t.y === 4)?.ground).toBe("station");
    expect(map.landmarks).toEqual([
      { id: "station", name: "みなと駅", x: 9, y: 5, width: 2, height: 2, depth: 16 },
    ]);
  });

  it("工事中の自分の店、競合の店、空き物件を見分けられる", () => {
    const own = map.lots.find((l) => l.storeId === storeId);
    expect(own).toMatchObject({
      kind: "constructing",
      badge: { text: "工事中 あと3週", tone: "info" },
      building: { colorKey: "player", style: 2 },
    });
    const rival = map.lots.find((l) => l.kind === "rivalStore");
    expect(rival?.rival?.priceLevel).toMatch(/%$/);
    expect(rival?.building?.colorKey).toMatch(/^rival\d$/);
    const listing = map.lots.find((l) => l.kind === "listing");
    expect(listing?.building).toBeNull();
    expect(listing?.listing?.standardOpeningCost).toMatch(/万円$/);
  });
});

describe("presentOpeningPlan / presentOpeningCost", () => {
  it("段階は4つずつ。お金が足りなければ、いくら足りないかを出す", () => {
    const v = presentOpeningPlan(start, content, property.id);
    expect(v.equipment).toHaveLength(2);
    expect(v.interior).toHaveLength(4);
    expect(presentOpeningCost(start, content, plan).affordable).toBe(true);
    const c = start.companies[playerId];
    if (c === undefined) throw new Error("会社がない");
    const poor: GameState = {
      ...start,
      companies: { ...start.companies, [playerId]: { ...c, cash: yen(1_000_000) } },
    };
    expect(presentOpeningCost(poor, content, plan).shortfall).toMatch(/^あと .+ 足りません$/);
  });

  it("ない物件はエラー", () => {
    expect(() => presentOpeningPlan(start, content, "property-999" as PropertyId)).toThrow();
  });
});

describe("presentStoreDetail", () => {
  const v = presentStoreDetail(after10.state, content, storeId);

  it("価格の選択肢は80〜130の5刻み。上げると客は減り、1人あたりのもうけは増える", () => {
    expect(v.price.options).toEqual([80, 85, 90, 95, 100, 105, 110, 115, 120, 125, 130]);
    expect(v.price.hintUp).toEqual({ customers: "down", perCustomer: "up" });
    expect(v.price.hintDown).toEqual({ customers: "up", perCustomer: "down" });
  });

  it("さばける数の内訳と、詰まりの一言", () => {
    expect(v.capacity?.seats).toBe(24 * 40);
    // 先週入れなかった客がいれば「詰まっています」、いなければ「まだ余裕があります」
    const lost = after10.state.stores[storeId]?.plHistory.at(-1)?.lostCustomers ?? 0;
    expect(v.capacity?.text).toMatch(lost > 0 ? /詰まっています$/ : /^まだ余裕があります/);
    expect(v.canDelegate).toBe(false);
    expect(v.reputation).toBe(Math.round(after10.state.stores[storeId]?.reputation ?? 0));
  });
});

describe("presentStorePl", () => {
  it("利益と費用の区分で並べ、人件費・家賃・食材費に目安の色をつける", () => {
    const v = presentStorePl(after10.state, content, storeId, "week");
    expect(v.title).toBe("店舗損益計算書");
    expect(v.sections.map((s) => s.label)).toEqual([
      "売上高",
      "売上原価",
      "売上総利益",
      "販売費及び一般管理費",
      "営業利益",
      "特別損失",
      "純利益",
    ]);
    const rows = v.sections.flatMap((s) => s.rows);
    for (const label of ["食材費", "人件費（店員）", "家賃"]) {
      expect(rows.find((r) => r.label === label)?.benchmark?.level).toMatch(/^(ok|caution|alert)$/);
    }
    expect(rows.find((r) => r.label === "売上")?.change).not.toBeNull();
  });

  it("直近4週は4週分を足し合わせ、先週との差は出さない", () => {
    const week = presentStorePl(after10.state, content, storeId, "week");
    const last4 = presentStorePl(after10.state, content, storeId, "last4");
    const sales = (v: typeof week) => v.sections[0]?.rows[0]?.amount;
    expect(sales(last4)).not.toBe(sales(week));
    expect(last4.sections[0]?.rows[0]?.change).toBeNull();
    expect(last4.trend.length).toBeLessThanOrEqual(12);
  });
});

describe("presentManagers", () => {
  it("候補と、雇っている店長", () => {
    const v = presentManagers(after10.state, content);
    expect(v.candidates).toHaveLength(3);
    const candidate = after10.state.companies[playerId]?.managerCandidates[0];
    if (candidate === undefined) throw new Error("候補がない");
    const hired = run(after10.state, {
      type: "appointManager",
      storeId,
      candidateId: candidate.id,
    });
    const after = presentManagers(hired, content);
    expect(after.employed).toHaveLength(1);
    expect(after.employed[0]?.storeName).toContain("商店街店");
    expect(presentStoreDetail(hired, content, storeId).canDelegate).toBe(true);
  });
});

describe("presentGameOver", () => {
  it("倒産していなければ null。倒産したら画面を出す", () => {
    expect(presentGameOver(after10.state)).toBeNull();
    const c = after10.state.companies[playerId];
    if (c === undefined) throw new Error("会社がない");
    const bankrupt: GameState = {
      ...after10.state,
      companies: {
        ...after10.state.companies,
        [playerId]: { ...c, solvency: { kind: "bankrupt", at: 10 as never } },
      },
    };
    expect(presentGameOver(bankrupt)).toMatchObject({
      title: "倒産しました",
      bankruptWeek: 10,
      summary: "11週のあいだ経営し、1店を出しました",
    });
  });
});
