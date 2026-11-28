import { createInitialState, valuesOf, type StoreId } from "@capital-inc/domain";
import { cafeMasterData as content, COFFEE_MACHINE, OVEN } from "@capital-inc/domain/test-support";
import { describe, expect, it } from "vitest";
import { applyCommand } from "./index";

const start = createInitialState(42, content);
const company = valuesOf(start.companies).find(
  (c) => start.holdings[c.holdingId]?.controller.kind === "player",
);
const property = valuesOf(start.properties).find((p) => p.listing.kind === "available");

describe("applyCommand", () => {
  it("openStore は domain の出店を呼び、結果をそのまま返す", () => {
    if (company === undefined || property === undefined) throw new Error("前提がない");
    const brandId = company.brandIds[0];
    if (brandId === undefined) throw new Error("業態がない");
    const result = applyCommand(
      start,
      {
        type: "openStore",
        companyId: company.id,
        propertyId: property.id,
        brandId,
        equipment: {
          [COFFEE_MACHINE]: { tier: 1, financing: "purchase" },
          [OVEN]: { tier: 1, financing: "purchase" },
        },
        interiorTier: 1,
        exteriorTier: 1,
        seats: 1,
      },
      { content },
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.events[0]?.type).toBe("storeConstructionStarted");
  });

  it("まだ作っていない操作は、黙って通さずに止める", () => {
    expect(() =>
      applyCommand(
        start,
        {
          type: "startRenovation",
          storeId: "store-1" as StoreId,
          work: { target: "interior", tier: 2 },
        },
        { content },
      ),
    ).toThrow("まだ作っていない操作");
  });
});
