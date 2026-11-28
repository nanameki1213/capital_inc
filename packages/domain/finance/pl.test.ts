import { describe, expect, it } from "vitest";
import type { StoreWeekPl } from "../contracts";
import { yen } from "../shared/money";
import { week } from "../shared/week";
import { cashExpenses, grossProfit, netProfit, operatingProfit } from "./pl";

const pl: StoreWeekPl = {
  week: week(5),
  customers: 1_000,
  lostCustomers: 50,
  satisfaction: { food: 60, service: 60, value: 60, comfort: 60, overall: 60 },
  sales: yen(600_000),
  costOfSales: { ingredients: yen(150_000) },
  sga: {
    staffWages: yen(231_000),
    managerSalary: yen(0),
    rent: yen(90_000),
    depreciation: yen(40_000),
    lease: yen(9_500),
    upfrontFee: yen(0),
    other: yen(7_000),
  },
  extraordinaryLosses: { leasePenalty: yen(1_000), lossOnSale: yen(2_000), writeOff: yen(3_000) },
};

describe("店舗損益計算書の各段の利益", () => {
  it("売上総利益 → 営業利益 → 純利益", () => {
    expect(grossProfit(pl)).toBe(450_000);
    expect(operatingProfit(pl)).toBe(450_000 - 231_000 - 90_000 - 40_000 - 9_500 - 7_000);
    expect(netProfit(pl)).toBe(72_500 - 6_000);
  });

  it("現金で払う費用には、減価償却費・前金・売却損・帳簿の残りを入れない", () => {
    expect(cashExpenses(pl)).toBe(150_000 + 231_000 + 90_000 + 9_500 + 7_000 + 1_000);
  });
});
