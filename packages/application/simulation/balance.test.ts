// フェーズ1のバランスのテスト（docs/design/balance-phase1.md 5章、coding-rules 7章）。
// 数字を直してこのテストが落ちたら、承認された目標から外れたことになる。
import {
  createInitialState,
  netProfit,
  valuesOf,
  type GameState,
  type Property,
} from "@capital-inc/domain";
import { cafeMasterData as content, COFFEE_MACHINE, OVEN } from "@capital-inc/domain/test-support";
import { describe, expect, it } from "vitest";
import { applyCommand } from "../commands";
import { advance } from "./tick";

const SEEDS = [42, 7, 1234, 99, 2024, 5, 31, 77];
const WEEKS = 43; // 工事3週 ＋ 開店から40週

function playerOf(s: GameState) {
  const c = valuesOf(s.companies).find(
    (x) => s.holdings[x.holdingId]?.controller.kind === "player",
  );
  if (c === undefined) throw new Error("プレイヤーの会社がない");
  return c;
}

/** 標準の段階ですべて買って出店する。席は物件の広さと28の小さいほう。 */
function openStandard(s: GameState, p: Property): GameState {
  const c = playerOf(s);
  const brandId = c.brandIds[0];
  if (brandId === undefined) throw new Error("業態がない");
  const r = applyCommand(
    s,
    {
      type: "openStore",
      companyId: c.id,
      propertyId: p.id,
      brandId,
      equipment: {
        [COFFEE_MACHINE]: { tier: 2, financing: "purchase" },
        [OVEN]: { tier: 2, financing: "purchase" },
      },
      interiorTier: 2,
      exteriorTier: 2,
      seats: Math.min(28, p.maxSeats),
    },
    { content },
  );
  if (!r.ok) throw new Error(r.error.kind);
  return r.state;
}

interface Run {
  readonly kind: string;
  /** 開店から黒字になるまでの週。ならなければ null。 */
  readonly weeksToProfit: number | null;
  readonly cash: number;
  readonly bankrupt: boolean;
}

function runAll(): Run[] {
  const runs: Run[] = [];
  for (const seed of SEEDS) {
    const start = createInitialState(seed, content);
    const listings = valuesOf(start.properties)
      .filter((p) => p.listing.kind === "available")
      .sort((a, b) => a.id.localeCompare(b.id));
    for (const p of listings) {
      const after = advance(openStandard(start, p), WEEKS, { content }).state;
      const company = after.companies[playerOf(start).id];
      const store = valuesOf(after.stores).find((s) => s.companyId === company?.id);
      const profits = store?.plHistory.map(netProfit) ?? [];
      const first = profits.findIndex((v, w) => w >= 3 && v > 0);
      runs.push({
        kind: p.locationKindId,
        weeksToProfit: first < 0 ? null : first - 3,
        cash: company?.cash ?? 0,
        bankrupt: company?.solvency.kind === "bankrupt",
      });
    }
  }
  return runs;
}

const median = (xs: readonly number[]) =>
  [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;

describe("フェーズ1のバランス（シード8つ × 地図の6件、標準の段階で出店して何も操作しない）", () => {
  const runs = runAll();

  it("商店街は、開店から黒字になるまでの週の中央が15週以下", () => {
    const shopping = runs.filter((r) => r.kind === "shoppingStreet");
    expect(shopping.length).toBeGreaterThan(0);
    expect(median(shopping.map((r) => r.weeksToProfit ?? 99))).toBeLessThanOrEqual(15);
  });

  it("4つの立地それぞれで、黒字にならない店は3割以下", () => {
    for (const kind of ["station", "shoppingStreet", "residential", "suburban"]) {
      const of = runs.filter((r) => r.kind === kind);
      if (of.length === 0) continue;
      expect(of.filter((r) => r.weeksToProfit === null).length / of.length).toBeLessThanOrEqual(
        0.3,
      );
    }
  });

  it("75%以上の店は倒産しない（何も操作しないと倒産しうる難しさは受け入れる：2026-11-28 オーナー判断。街の区画（#79）で駅前の取り合いが強くなったので8割から下げた）", () => {
    expect(runs.filter((r) => !r.bankrupt).length / runs.length).toBeGreaterThanOrEqual(0.75);
  });

  it("43週後の現金の中央は、最初の現金の2倍（1,200万円）以下（儲かりすぎない）", () => {
    expect(median(runs.map((r) => r.cash))).toBeLessThanOrEqual(12_000_000);
  });
});

describe("bot の動き（シード8つ、40週）", () => {
  it("bot の出店と撤退は、シードごとに1〜4回。現金がマイナスで終わる bot の会社はない", () => {
    for (const seed of SEEDS) {
      const { state, events } = advance(createInitialState(seed, content), 40, { content });
      const bots = valuesOf(state.companies).filter(
        (c) => state.holdings[c.holdingId]?.controller.kind === "bot",
      );
      const botIds = new Set(bots.map((c) => c.id));
      const moves = events.filter(
        (e) =>
          (e.type === "storeConstructionStarted" || e.type === "storeClosed") &&
          botIds.has(e.companyId),
      ).length;
      expect(moves, `シード${String(seed)}`).toBeGreaterThanOrEqual(1);
      expect(moves, `シード${String(seed)}`).toBeLessThanOrEqual(4);
      for (const c of bots)
        expect(c.cash, `シード${String(seed)} ${c.name}`).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("シード42で30週の通し（coding-rules 7章）", () => {
  it("商店街に標準の段階で出店して30週回したときの、店舗損益計算書と評判", () => {
    const start = createInitialState(42, content);
    const p = valuesOf(start.properties)
      .filter((x) => x.listing.kind === "available" && x.locationKindId === "shoppingStreet")
      .sort((a, b) => a.id.localeCompare(b.id))[0];
    if (p === undefined) throw new Error("シード42に商店街の物件がない");
    const after = advance(openStandard(start, p), 30, { content }).state;
    const store = valuesOf(after.stores).find((s) => s.companyId === playerOf(start).id);
    expect({
      reputation: Math.round((store?.reputation ?? 0) * 10) / 10,
      weeks: store?.plHistory.map((pl) => [
        pl.week,
        pl.customers,
        pl.lostCustomers,
        pl.sales,
        netProfit(pl),
      ]),
      cash: after.companies[playerOf(start).id]?.cash,
    }).toMatchSnapshot();
  });
});
