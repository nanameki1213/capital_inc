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
