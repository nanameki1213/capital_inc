import { describe, expect, it } from "vitest";
import { presentCommandError } from "../presenters/command-error";
import { commands, toOpeningPlan } from "./builders";

describe("commands", () => {
  it("文字列の ID から Command を作る", () => {
    expect(commands.setPriceLevel("store-1", 105)).toEqual({
      type: "setPriceLevel",
      storeId: "store-1",
      priceLevel: 105,
    });
    expect(commands.setDelegation("store-1", "staffCount", true)).toEqual({
      type: "setDelegation",
      storeId: "store-1",
      duty: "staffCount",
      delegated: true,
    });
    expect(commands.closeStore("store-2")).toEqual({ type: "closeStore", storeId: "store-2" });
  });

  it("お金は整数の円だけ受け付ける", () => {
    expect(commands.setHourlyWage("store-1", 1_200)).toEqual({
      type: "setHourlyWage",
      storeId: "store-1",
      hourlyWage: 1_200,
    });
    expect(() => commands.setHourlyWage("store-1", 1_200.5)).toThrow(RangeError);
    expect(() => commands.setManagerSalary("manager-1", 0.5)).toThrow(RangeError);
  });

  it("出店の画面で選んだものを、出店の Command にする", () => {
    const input = {
      companyId: "company-1",
      propertyId: "property-3",
      brandId: "brand-1",
      equipment: { coffeeMachine: { tier: 2 as const, financing: "lease" as const } },
      interiorTier: 1 as const,
      exteriorTier: 3 as const,
      seats: 20,
    };
    expect(commands.openStore(input)).toEqual({ type: "openStore", ...input });
    expect(toOpeningPlan(input).equipment).toEqual(input.equipment);
  });
});

describe("presentCommandError", () => {
  it("受け付けられなかった理由を、画面に出す一言にする", () => {
    expect(
      presentCommandError({
        kind: "insufficientCash",
        required: 5_000_000 as never,
        available: 3_766_000 as never,
      }),
    ).toBe("お金が 123.4万円 足りません");
    expect(presentCommandError({ kind: "noManager" })).toBe("店長がいないので、任せられません");
    expect(presentCommandError({ kind: "bankrupt" })).toBe("倒産したので、操作できません");
  });
});
