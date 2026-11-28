import { createBundledContentSource } from "@capital-inc/adapters";
import { describe, expect, it } from "vitest";
import { createGame } from "./controller";

const content = createBundledContentSource().load();

describe("createGame", () => {
  it("新しいゲームは週0、店なし、地図と店長の表示用データがそろっている", () => {
    const game = createGame(content, 42);
    const s = game.getSnapshot();
    expect(s.header.week).toBe(0);
    expect(s.header.storeCount).toBe(0);
    expect(s.map.tiles).toHaveLength(20 * 12);
    expect(s.weekResult).toBeNull();
    expect(s.gameOver).toBeNull();
    expect(s.player.companyId).not.toBe("");
  });

  it("出店して次の週へ進むと、週の結果が出て、閉じると消える。購読している画面に知らせる", () => {
    const game = createGame(content, 42);
    let notified = 0;
    const unsubscribe = game.subscribe(() => (notified += 1));
    const listing = game.getSnapshot().map.lots.find((l) => l.kind === "listing");
    if (listing === undefined) throw new Error("空き物件がない");
    const { companyId, brandId } = game.getSnapshot().player;
    const plan = game.openingPlan(listing.propertyId);
    const result = game.send(
      game.commands.openStore({
        companyId,
        propertyId: listing.propertyId,
        brandId,
        equipment: Object.fromEntries(
          plan.equipment.map((e) => [
            e.typeId,
            { tier: 1 as const, financing: "purchase" as const },
          ]),
        ),
        interiorTier: 1,
        exteriorTier: 1,
        seats: 10,
      }),
    );
    expect(result).toEqual({ ok: true });
    game.nextWeek();
    expect(game.getSnapshot().weekResult?.weekLabel).toBe("第1週");
    game.closeWeekResult();
    expect(game.getSnapshot().weekResult).toBeNull();
    expect(notified).toBe(3);
    unsubscribe();
  });

  it("受け付けられなかった操作は、理由の一言を返し、状態は変えない", () => {
    const game = createGame(content, 42);
    const before = game.getSnapshot();
    expect(game.send(game.commands.setPriceLevel("store-999", 100))).toEqual({
      ok: false,
      message: "見つかりませんでした",
    });
    expect(game.getSnapshot()).toBe(before);
  });
});

describe("前に出店したときの段階を覚える", () => {
  it("出店が通ったら、設備の段階と買い方、内装・外装の段階を覚える。通らなかったときは覚えない", () => {
    const game = createGame(content, 42);
    expect(game.lastOpeningChoice()).toBeNull();
    const listings = game.getSnapshot().map.lots.filter((l) => l.kind === "listing");
    const [first, second] = listings;
    if (first === undefined || second === undefined) throw new Error("空き物件が足りない");
    const { companyId, brandId } = game.getSnapshot().player;
    const plan = game.openingPlan(first.propertyId);
    const [coffee, oven] = plan.equipment.map((e) => e.typeId);
    if (coffee === undefined || oven === undefined) throw new Error("設備がない");
    const input = {
      companyId,
      propertyId: first.propertyId,
      brandId,
      equipment: {
        [coffee]: { tier: 3 as const, financing: "lease" as const },
        [oven]: { tier: 1 as const, financing: "purchase" as const },
      },
      interiorTier: 1 as const,
      exteriorTier: 4 as const,
      seats: 10,
    };
    // お金が足りない組み合わせは通らず、覚えない
    expect(
      game.send(game.commands.openStore({ ...input, interiorTier: 4, exteriorTier: 4, seats: 30 }))
        .ok,
    ).toBe(false);
    expect(game.lastOpeningChoice()).toBeNull();
    expect(game.send(game.commands.openStore(input))).toEqual({ ok: true });
    expect(game.lastOpeningChoice()).toEqual({
      equipment: input.equipment,
      interiorTier: 1,
      exteriorTier: 4,
    });
  });
});
