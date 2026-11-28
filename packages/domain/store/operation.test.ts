import { describe, expect, it } from "vitest";
import type { DepreciableAsset, GameState, Lease, Store, StoreWeekPl } from "../contracts";
import { createInitialState } from "../initial-state";
import { deriveRng } from "../shared/random";
import { recordFrom, valuesOf } from "../shared/record";
import { yen } from "../shared/money";
import { week } from "../shared/week";
import { CAFE, cafeMasterData as content } from "../test-support/cafe-master-data";
import { chargeLease, depreciate, operateOpenStores, perCustomer } from "./operation";

const rules = content.rules;
const format = content.formats[CAFE];
if (format === undefined) throw new Error("カフェがない");

describe("perCustomer", () => {
  const store = { priceLevel: 100 } as Store; // テストで使う欄だけ
  it("カフェの客単価は 647.5円、1人の食材費は 162.5円", () => {
    expect(perCustomer(store, format)).toEqual({ spend: 647.5, ingredientCost: 162.5 });
  });
  it("値上げは売上にだけかかり、食材費は変わらない", () => {
    expect(perCustomer({ ...store, priceLevel: 120 }, format)).toEqual({
      spend: 777,
      ingredientCost: 162.5,
    });
  });
});

describe("depreciate", () => {
  const asset: DepreciableAsset = {
    acquisitionCost: yen(900_000),
    depreciatedTotal: yen(0),
    depreciationStartsAt: week(3),
  };

  it("始まる週より前は0", () => {
    expect(depreciate(asset, week(2), rules).amount).toBe(0);
    expect(depreciate({ ...asset, depreciationStartsAt: null }, week(10), rules).amount).toBe(0);
  });

  it("毎週 900,000 × 0.9 ÷ 104 を丸めた額。104週でちょうど90%、10%が残る", () => {
    let a = asset;
    const amounts: number[] = [];
    for (let w = 3; w < 3 + 110; w++) {
      const d = depreciate(a, week(w), rules);
      amounts.push(d.amount);
      a = d.asset;
    }
    expect(amounts[0]).toBe(7_788);
    expect(a.depreciatedTotal).toBe(810_000);
    expect(amounts.slice(104)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(a.acquisitionCost - a.depreciatedTotal).toBe(90_000);
  });
});

describe("chargeLease", () => {
  const lease: Lease = {
    weeklyPayment: yen(9_500),
    originalWeeklyPayment: yen(9_500),
    startedAt: week(3),
    endsAt: week(107),
    renewals: 0,
  };

  it("始まる前は0、期間中は週のリース料", () => {
    expect(chargeLease(lease, week(2), rules).amount).toBe(0);
    expect(chargeLease(lease, week(50), rules)).toEqual({ amount: 9_500, lease, renewed: false });
  });

  it("終わる週に、元の2割で2年借りなおす", () => {
    const r = chargeLease(lease, week(107), rules);
    expect(r.renewed).toBe(true);
    expect(r.amount).toBe(1_900);
    expect(r.lease).toEqual({
      ...lease,
      weeklyPayment: 1_900,
      startedAt: 107,
      endsAt: 211,
      renewals: 1,
    });
  });

  it("借りなおしたあとも、元のリース料の2割のまま", () => {
    const once = chargeLease(lease, week(107), rules).lease;
    expect(chargeLease(once, week(211), rules).lease.weeklyPayment).toBe(1_900);
  });
});

describe("operateOpenStores", () => {
  const base = createInitialState(42, content);
  const target = valuesOf(base.stores).sort((a, b) => a.id.localeCompare(b.id))[0];
  if (target === undefined) throw new Error("店がない");
  const property = base.properties[target.propertyId];
  if (property === undefined) throw new Error("物件がない");

  // 標準の段階・席24・店員3人・すべて買った店に、客900人の来店の記録がある状態
  const standard: Store = {
    ...target,
    equipment: recordFrom(
      Object.keys(target.equipment).map((k) => [
        k,
        {
          tier: 2 as const,
          holding: {
            kind: "purchased" as const,
            asset: {
              acquisitionCost: yen(k === "oven" ? 450_000 : 900_000),
              depreciatedTotal: yen(0),
              depreciationStartsAt: week(0),
            },
          },
        },
      ]),
    ), // 業態の2種類をそのまま入れなおした
    interior: {
      tier: 2,
      assets: [
        {
          acquisitionCost: yen(1_500_000),
          depreciatedTotal: yen(0),
          depreciationStartsAt: week(0),
        },
      ],
    },
    exterior: {
      tier: 2,
      assets: [
        { acquisitionCost: yen(500_000), depreciatedTotal: yen(0), depreciationStartsAt: week(0) },
      ],
    },
    seats: {
      count: 24,
      assets: [
        { acquisitionCost: yen(720_000), depreciatedTotal: yen(0), depreciationStartsAt: week(0) },
      ],
    },
    staff: { count: 3, hourlyWage: yen(1_100) },
    priceLevel: 100,
    managerId: null,
  };
  const visit = (w: number): StoreWeekPl => ({
    week: week(w),
    customers: 900,
    lostCustomers: 10,
    satisfaction: { food: 55, service: 50, value: 60, comfort: 45, overall: 52.5 },
    sales: yen(0),
    costOfSales: { ingredients: yen(0) },
    sga: {
      staffWages: yen(0),
      managerSalary: yen(0),
      rent: yen(0),
      depreciation: yen(0),
      lease: yen(0),
      upfrontFee: yen(0),
      other: yen(0),
    },
    extraordinaryLosses: { leasePenalty: yen(0), lossOnSale: yen(0), writeOff: yen(0) },
  });
  const at = (s: Store, w: number): GameState => ({
    ...base,
    week: week(w),
    stores: { [s.id]: s },
  });
  const run = (s: GameState) =>
    operateOpenStores(s, { content, rng: deriveRng(s.seed, s.week, "storeOperation") });

  it("設計の例：客900人で、売上582,750円・食材費146,250円・人件費231,000円・維持費11,000円", () => {
    const out = run(at({ ...standard, plHistory: [visit(5)] }, 5));
    const pl = out.state.stores[standard.id]?.plHistory.at(-1);
    expect(pl?.customers).toBe(900);
    expect(pl?.lostCustomers).toBe(10);
    expect(pl?.sales).toBe(582_750);
    expect(pl?.costOfSales.ingredients).toBe(146_250);
    expect(pl?.sga.staffWages).toBe(231_000);
    expect(pl?.sga.rent).toBe(property.weeklyRent);
    expect(pl?.sga.depreciation).toBe(7_788 + 3_894 + 12_981 + 4_327 + 6_231);
    expect(pl?.sga.other).toBe(3_000 + 2_000 + 4_000 + 2_000);
    expect(out.state.stores[standard.id]?.plHistory).toHaveLength(1);
  });

  it("その週の来店の記録がなければ、客0人として費用だけを記録する", () => {
    const pl = run(at({ ...standard, plHistory: [] }, 5)).state.stores[standard.id]?.plHistory.at(
      -1,
    );
    expect(pl?.week).toBe(5);
    expect(pl?.sales).toBe(0);
    expect(pl?.sga.staffWages).toBe(231_000);
    expect(pl?.sga.rent).toBe(property.weeklyRent);
  });

  it("工事の最後の週の終わりに開店した店（開店が次の週）は、まだ営業しない", () => {
    const justOpened = { ...standard, openedAt: week(6), plHistory: [] };
    expect(run(at(justOpened, 5)).state.stores[standard.id]).toEqual(justOpened);
  });

  it("リースの期間が終わる週に借りなおし、leaseRenewed を出す", () => {
    const leased: Store = {
      ...standard,
      equipment: {
        ...standard.equipment,
        ["coffeeMachine" as never]: {
          tier: 2,
          holding: {
            kind: "leased",
            lease: {
              weeklyPayment: yen(9_500),
              originalWeeklyPayment: yen(9_500),
              startedAt: week(0),
              endsAt: week(104),
              renewals: 0,
            },
          },
        },
      },
      plHistory: [visit(104)],
    };
    const out = run(at(leased, 104));
    expect(out.events).toEqual([
      {
        type: "leaseRenewed",
        week: 104,
        storeId: standard.id,
        equipmentTypeId: "coffeeMachine",
        weeklyPayment: 1_900,
      },
    ]);
    expect(out.state.stores[standard.id]?.plHistory.at(-1)?.sga.lease).toBe(1_900);
  });
});
