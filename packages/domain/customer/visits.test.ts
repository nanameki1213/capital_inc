import { describe, expect, it } from "vitest";
import type { GameState, Manager, ManagerId, Store } from "../contracts";
import { createInitialState } from "../initial-state";
import { createRng, deriveRng } from "../shared/random";
import { recordFrom, valuesOf } from "../shared/record";
import { week } from "../shared/week";
import { cafeMasterData as content, CAFE } from "../test-support/cafe-master-data";
import {
  baseDemand,
  capacityOf,
  competitionShare,
  computeVisits,
  satisfactionOf,
  visitsOf,
} from "./visits";

const format = content.formats[CAFE];
if (format === undefined) throw new Error("カフェがない");

// bot の店を1つだけ残した状態（競合なし）を作り、その店を標準の段階にそろえる
const base = createInitialState(42, content);
const first = valuesOf(base.stores).sort((a, b) => a.id.localeCompare(b.id))[0];
if (first === undefined) throw new Error("店がない");
const standard = (s: Store): Store => ({
  ...s,
  equipment: recordFrom(
    Object.entries(s.equipment).map(([k, slot]) => [k, { ...slot, tier: 2 as const }]),
  ),
  interior: { ...s.interior, tier: 2 },
  exterior: { ...s.exterior, tier: 2 },
  seats: { ...s.seats, count: 24 },
  staff: { count: 3, hourlyWage: s.staff.hourlyWage },
  morale: 60,
  reputation: 20,
  priceLevel: 100,
  managerId: null,
});
const solo: GameState = { ...base, stores: { [first.id]: standard(first) } };
const store = solo.stores[first.id] as Store; // 直前に入れた店
const property = solo.properties[store.propertyId];
if (property === undefined) throw new Error("物件がない");

const withStore = (s: GameState, change: Partial<Store>): GameState => ({
  ...s,
  stores: { ...s.stores, [first.id]: { ...store, ...change } },
});
const demandOf = (change: Partial<Store>) =>
  baseDemand({ ...store, ...change }, property, format, content);

describe("来たい客の数", () => {
  it("人通り × 12% × 相性 × 価格の効き × 呼び込む力（評判20・外装標準なら 0.3 × 1 ＋ 0.7 × 0.4 ＝ 0.58）", () => {
    const affinity = format.locationAffinity[property.locationKindId] ?? 1;
    // 標準の内装は価格への許容が +5% なので、価格100%でも実質の価格は 1 ÷ 1.05
    const priceEffect = (1 / 1.05) ** -1.5;
    expect(demandOf({})).toBeCloseTo(property.footTraffic * 0.12 * affinity * priceEffect * 0.58);
  });

  it("値上げで減り、値下げで増える。内装が良いと値上げで減りにくい", () => {
    expect(demandOf({ priceLevel: 120 })).toBeLessThan(demandOf({}));
    expect(demandOf({ priceLevel: 80 })).toBeGreaterThan(demandOf({}));
    expect(demandOf({ priceLevel: 120, interior: { ...store.interior, tier: 4 } })).toBeGreaterThan(
      demandOf({ priceLevel: 120 }),
    );
  });

  it("評判と外装で増える", () => {
    expect(demandOf({ reputation: 60 })).toBeGreaterThan(demandOf({}));
    expect(demandOf({ exterior: { ...store.exterior, tier: 4 } })).toBeGreaterThan(demandOf({}));
  });
});

describe("競合", () => {
  const rival = valuesOf(base.stores).find((s) => s.id !== first.id);
  if (rival === undefined) throw new Error("2つめの店がない");
  const placeRival = (dx: number, rep: number): GameState => {
    const there = base.properties[rival.propertyId];
    if (there === undefined) throw new Error("物件がない");
    return {
      ...solo,
      stores: { ...solo.stores, [rival.id]: { ...standard(rival), reputation: rep } },
      properties: {
        ...solo.properties,
        [rival.propertyId]: {
          ...there,
          townId: property.townId,
          position: { x: property.position.x + dx, y: property.position.y },
        },
      },
    };
  };

  it("近くに店がなければ取られない", () => {
    expect(competitionShare(store, solo, content)).toBe(1);
  });

  it("隣に同じくらいの店があると約31%を取られ、4マス離れれば影響しない", () => {
    expect(competitionShare(store, placeRival(1, 20), content)).toBeCloseTo(1 / (1 + 0.6 * 0.75));
    expect(competitionShare(store, placeRival(4, 20), content)).toBe(1);
  });

  it("相手の評判が高いほど、多く取られる", () => {
    expect(competitionShare(store, placeRival(1, 60), content)).toBeLessThan(
      competitionShare(store, placeRival(1, 20), content),
    );
  });

  it("工事中の店や、ほかの業態の店とは取り合わない", () => {
    const s = placeRival(1, 20);
    const constructing: GameState = {
      ...s,
      stores: {
        ...s.stores,
        [rival.id]: {
          ...(s.stores[rival.id] as Store),
          status: { kind: "constructing", completesAt: week(3) },
        },
      },
    };
    expect(competitionShare(store, constructing, content)).toBe(1);
  });
});

describe("さばける数", () => {
  it("標準の段階・席24・店員3人・士気60：席960、設備1,600、人手1,529。席が詰まり", () => {
    const c = capacityOf(store, solo, format, content);
    expect(c.seats).toBe(960);
    expect(c.equipment).toBe(1_600);
    expect(c.staff).toBeCloseTo(3 * 70 * 7 * 1.04);
    expect(c.total).toBe(960);
  });

  it("一番弱い設備で決まる（オーブンだけ最低限なら 500 ÷ 0.5 ＝ 1,000）", () => {
    const oven = {
      ...store,
      equipment: {
        ...store.equipment,
        oven: {
          ...(store.equipment["oven" as never] as Store["equipment"][never]),
          tier: 1 as const,
        },
      },
    };
    expect(capacityOf(oven, solo, format, content).equipment).toBe(1_000);
  });

  it("店長の運営の力で、人手が増える", () => {
    const managerId = "manager-1" as ManagerId;
    const manager = {
      id: managerId,
      abilities: { operations: 80, coaching: 50, leadership: 50 },
    } as Manager; // テストで使う欄だけ
    const s = { ...withStore(solo, { managerId }), managers: { [managerId]: manager } };
    expect(capacityOf({ ...store, managerId }, s, format, content).staff).toBeCloseTo(
      3 * 70 * 7 * 1.04 * 1.16,
    );
  });
});

describe("満足度", () => {
  it("標準の段階・価格100%・士気60・店長なし・空いている", () => {
    const value = 60 - 100 * (1 / 1.05 - 1); // 標準の内装の許容 +5% で、値ごろ感は約64.8
    const s = satisfactionOf(store, solo, 0.5, content);
    expect(s.food).toBe(55);
    expect(s.service).toBeCloseTo(0.6 * 60 + 0.4 * 40);
    expect(s.value).toBeCloseTo(value);
    expect(s.comfort).toBe(45);
    expect(s.overall).toBeCloseTo((55 + 52 + value + 45) / 4);
  });

  it("満席だと、接客は15点、居心地は7.5点下がる", () => {
    const full = satisfactionOf(store, solo, 1, content);
    expect(full.service).toBeCloseTo(52 - 15);
    expect(full.comfort).toBeCloseTo(45 - 7.5);
  });

  it("値上げで値ごろ感が下がる（内装の許容がなければ110%で50）", () => {
    const plain = { ...store, priceLevel: 110, interior: { ...store.interior, tier: 1 as const } };
    expect(satisfactionOf(plain, solo, 0.5, content).value).toBeCloseTo(50);
  });
});

describe("客の来店（1週間）", () => {
  it("入れた客 ＝ min(来たい客, さばける数)。取りこぼしはその差", () => {
    const v = visitsOf(
      { ...store, reputation: 100 },
      withStore(solo, { reputation: 100 }),
      content,
      createRng(1),
    ).value;
    expect(v.customers).toBe(Math.min(v.demand, v.capacity));
    expect(v.lostCustomers).toBe(v.demand - v.customers);
    expect(v.customers).toBe(960); // 評判100なら、席が詰まる
    expect(v.lostCustomers).toBeGreaterThan(0);
  });

  it("ぶれは ±5% に収まる", () => {
    const plain = Math.floor(demandOf({}));
    for (let seed = 0; seed < 50; seed++) {
      const v = visitsOf(store, solo, content, createRng(seed)).value;
      expect(v.demand).toBeGreaterThanOrEqual(Math.floor(plain * 0.95) - 1);
      expect(v.demand).toBeLessThanOrEqual(Math.ceil(plain * 1.05));
    }
  });

  it("開店している店にだけ、その週の記録（客数と満足度、お金は0）を足す", () => {
    const s: GameState = { ...base, week: week(7) };
    const out = computeVisits(s, { content, rng: deriveRng(s.seed, s.week, "customerVisit") });
    for (const st of valuesOf(out.state.stores)) {
      const last = st.plHistory.at(-1);
      expect(last?.week).toBe(7);
      expect(last?.customers).toBeGreaterThan(0);
      expect(last?.sales).toBe(0);
    }
    expect(computeVisits(s, { content, rng: deriveRng(s.seed, s.week, "customerVisit") })).toEqual(
      out,
    );
  });
});
