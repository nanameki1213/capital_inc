import { describe, expect, it } from "vitest";
import type { GameState, PropertyId, TownId } from "../contracts";
import { createInitialState } from "../initial-state";
import { createRng, deriveRng } from "../shared/random";
import { valuesOf } from "../shared/record";
import { week } from "../shared/week";
import { cafeMasterData as content } from "../test-support/cafe-master-data";
import { generateProperty, refreshListings } from "./listings";

const townId = "town-1" as TownId; // テスト用の ID
const make = (seed: number, n: number) =>
  generateProperty(
    { id: `property-${String(n)}` as PropertyId, townId, listedAt: week(5), taken: [], content },
    createRng(seed),
  ).value;

describe("generateProperty", () => {
  it("同じ乱数なら同じ物件になる", () => {
    expect(make(1, 1)).toEqual(make(1, 1));
  });

  it("立地の幅に収まり、家賃と前金は1,000円、人通りは10人単位", () => {
    for (let seed = 0; seed < 200; seed++) {
      const p = make(seed, seed);
      const def = content.locationKinds[p.locationKindId];
      expect(def).toBeDefined();
      if (def === undefined) continue;
      expect(p.footTraffic).toBeGreaterThanOrEqual(def.footTraffic.min);
      expect(p.footTraffic).toBeLessThanOrEqual(def.footTraffic.max);
      expect(p.weeklyRent).toBeGreaterThanOrEqual(def.weeklyRent.min);
      expect(p.weeklyRent).toBeLessThanOrEqual(def.weeklyRent.max);
      expect(p.upfrontFee).toBeGreaterThanOrEqual(def.upfrontFee.min);
      expect(p.upfrontFee).toBeLessThanOrEqual(def.upfrontFee.max);
      expect(p.maxSeats).toBeGreaterThanOrEqual(def.maxSeats.min);
      expect(p.maxSeats).toBeLessThanOrEqual(def.maxSeats.max);
      expect(p.weeklyRent % 1_000).toBe(0);
      expect(p.upfrontFee % 1_000).toBe(0);
      expect(p.footTraffic % 10).toBe(0);
      expect(p.listing).toMatchObject({ kind: "available" });
      if (p.listing.kind === "available") {
        expect([7, 8]).toContain(p.listing.expiresAt); // 並べた週5 + 2〜3週
      }
    }
  });

  it("同じ立地なら、人通りの多い物件ほど家賃も前金も高い", () => {
    const props = Array.from({ length: 300 }, (_, i) => make(i, i));
    for (const kind of new Set(props.map((p) => p.locationKindId))) {
      const same = props
        .filter((p) => p.locationKindId === kind)
        .sort((a, b) => a.footTraffic - b.footTraffic);
      for (let i = 1; i < same.length; i++) {
        const prev = same[i - 1];
        const cur = same[i];
        if (prev === undefined || cur === undefined) continue;
        expect(cur.weeklyRent).toBeGreaterThanOrEqual(prev.weeklyRent - 1_000); // 丸めの分だけゆるめる
        expect(cur.upfrontFee).toBeGreaterThanOrEqual(prev.upfrontFee - 1_000);
      }
    }
  });

  it("4つの立地がすべて出てくる", () => {
    const kinds = new Set(Array.from({ length: 300 }, (_, i) => make(i, i).locationKindId));
    expect(kinds.size).toBe(4);
  });
});

describe("refreshListings", () => {
  const start = createInitialState(42, content);
  const ctxAt = (s: GameState) => ({ content, rng: deriveRng(s.seed, s.week, "storeOperation") });
  const available = (s: GameState) =>
    valuesOf(s.properties).filter((p) => p.listing.kind === "available");

  it("次の週に期限が来る物件を外し、6件まで足す", () => {
    const next = refreshListings(start, ctxAt(start));
    expect(available(next)).toHaveLength(6);
    for (const p of available(next)) {
      if (p.listing.kind === "available") expect(p.listing.expiresAt).toBeGreaterThan(1);
    }
    const gone = available(start).filter(
      (p) => p.listing.kind === "available" && p.listing.expiresAt <= 1,
    );
    for (const p of gone) expect(next.properties[p.id]).toBeUndefined();
  });

  it("店が出た物件は外さない", () => {
    let s = start;
    for (let w = 0; w < 10; w++) s = { ...refreshListings(s, ctxAt(s)), week: week(w + 1) };
    const occupied = valuesOf(start.properties).filter((p) => p.listing.kind === "occupied");
    for (const p of occupied) expect(s.properties[p.id]).toEqual(p);
  });

  it("物件はほかの物件と重ならない", () => {
    let s = start;
    for (let w = 0; w < 20; w++) {
      s = { ...refreshListings(s, ctxAt(s)), week: week(w + 1) };
      const positions = valuesOf(s.properties).map(
        (p) => `${String(p.position.x)},${String(p.position.y)}`,
      );
      expect(new Set(positions).size).toBe(positions.length);
    }
  });

  it("全部が同じ週に入れ替わらない（どの週も、残る物件がある）", () => {
    let s = start;
    for (let w = 0; w < 20; w++) {
      const next = { ...refreshListings(s, ctxAt(s)), week: week(w + 1) };
      const before = new Set(available(s).map((p) => p.id));
      const kept = available(next).filter((p) => before.has(p.id));
      expect(kept.length).toBeGreaterThan(0);
      s = next;
    }
  });
});
