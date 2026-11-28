import { describe, expect, it } from "vitest";
import type { LocationKindId } from "../contracts";
import { createInitialState } from "../initial-state";
import { deriveRng } from "../shared/random";
import { valuesOf } from "../shared/record";
import { week } from "../shared/week";
import { cafeMasterData as content } from "../test-support/cafe-master-data";
import { refreshListings } from "./listings";
import { cellOf, cellsOfKind } from "./town-layout";

const town = content.town;
const kind = (k: string) => k as LocationKindId; // テスト用の立地の ID

describe("cellOf / cellsOfKind", () => {
  it("区画のマスの数：駅前20、商店街48、住宅地84、郊外22", () => {
    expect(cellsOfKind(town, kind("station"))).toHaveLength(20);
    expect(cellsOfKind(town, kind("shoppingStreet"))).toHaveLength(48);
    expect(cellsOfKind(town, kind("residential"))).toHaveLength(84);
    expect(cellsOfKind(town, kind("suburban"))).toHaveLength(22);
  });

  it("真ん中は駅、十字の大通り、地図の外は空き地", () => {
    expect(cellOf(town, 9, 5)).toEqual({ kind: "landmark", landmarkId: "station" });
    expect(cellOf(town, 0, 6)).toEqual({ kind: "road" });
    expect(cellOf(town, 10, 0)).toEqual({ kind: "road" });
    expect(cellOf(town, 99, 99)).toEqual({ kind: "empty" });
  });
});

describe("物件は、その立地の区画に置かれる", () => {
  it("初期状態と、20週の入れ替わりのあいだ、すべての物件が自分の立地のマスにある", () => {
    let s = createInitialState(42, content);
    for (let w = 0; w <= 20; w++) {
      for (const p of valuesOf(s.properties)) {
        expect(cellOf(town, p.position.x, p.position.y)).toEqual({
          kind: "location",
          locationKindId: p.locationKindId,
        });
      }
      s = {
        ...refreshListings(s, { content, rng: deriveRng(s.seed, s.week, "storeOperation") }),
        week: week(w + 1),
      };
    }
  });

  it("区画に空きがなければ、空きのある立地で選びなおす", () => {
    // 駅前の区画をすべて埋めた状態で物件を作っても、駅前には置かれない
    const s = createInitialState(42, content);
    const station = cellsOfKind(town, kind("station"));
    const full = {
      ...s,
      properties: Object.fromEntries(
        station.map((c, i) => [
          `fill-${String(i)}`,
          {
            ...valuesOf(s.properties)[0],
            id: `fill-${String(i)}`,
            position: c,
            listing: { kind: "occupied", storeId: "x" },
          },
        ]),
      ),
    } as unknown as typeof s; // テスト用に、駅前を埋める物件だけを並べた状態
    const after = refreshListings(full, {
      content,
      rng: deriveRng(s.seed, s.week, "storeOperation"),
    });
    const added = valuesOf(after.properties).filter((p) => p.listing.kind === "available");
    expect(added.length).toBeGreaterThan(0);
    expect(added.every((p) => p.locationKindId !== "station")).toBe(true);
  });
});
