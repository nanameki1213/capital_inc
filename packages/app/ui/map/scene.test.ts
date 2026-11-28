import { createBundledContentSource } from "@capital-inc/adapters";
import { describe, expect, it } from "vitest";
import { createGame } from "../../game/controller";
import { COMPANY_COLORS, GROUND_COLORS } from "./palette";
import { BUILDING_SIZE, buildScene, worldOf } from "./scene";

const view = createGame(createBundledContentSource().load(), 42).getSnapshot().map;
const scene = buildScene(view);

describe("buildScene", () => {
  it("マスの真ん中に置く（地図の x が3Dの x、y が3Dの z）", () => {
    expect(worldOf(0, 0)).toEqual([0.5, 0.5]);
    expect(scene.center).toEqual([10, 6]);
    expect(scene.tiles).toHaveLength(240);
    expect(scene.tiles.find((t) => t.key === "0,6")?.color).toBe(GROUND_COLORS.road);
  });

  it("店は会社の色の屋根。外装の段階で飾りが増える", () => {
    for (const lot of scene.lots.filter((l) => l.kind === "rivalStore")) {
      expect(Object.values(COMPANY_COLORS)).toContain(lot.roof);
    }
    const src = view.lots.find((l) => l.building !== null && l.kind !== "closed");
    const lot = scene.lots.find((l) => l.id === src?.propertyId);
    if (src?.building == null || lot === undefined) throw new Error("店がない");
    expect(lot.awning).toBe(src.building.style >= 2);
    expect(lot.sign).toBe(src.building.style >= 3);
    expect(lot.rooftopGarden).toBe(src.building.style >= 4);
    expect(lot.width).toBe(BUILDING_SIZE[src.building.size].width);
  });

  it("駅は2 × 2マスの真ん中に置く", () => {
    expect(scene.landmarks).toEqual([
      { id: "station", name: "みなと駅", x: 10, z: 6, width: 2, depth: 2 },
    ]);
  });

  it("空き物件には、人は並ばない", () => {
    for (const lot of scene.lots.filter((l) => l.kind === "listing")) expect(lot.people).toBe(0);
  });
});
