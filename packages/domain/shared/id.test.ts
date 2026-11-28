import { describe, expect, it } from "vitest";
import { roundToUnit, takeIdSeq } from "./id";

describe("takeIdSeq", () => {
  it("通し番号から ID を作り、番号を1つ進める", () => {
    expect(takeIdSeq({ nextIdSeq: 12 }, "store")).toEqual({ id: "store-12", nextIdSeq: 13 });
  });
});

describe("roundToUnit", () => {
  it("単位の倍数に四捨五入する", () => {
    expect(roundToUnit(123_499, 1_000)).toBe(123_000);
    expect(roundToUnit(123_500, 1_000)).toBe(124_000);
    expect(roundToUnit(8_004, 10)).toBe(8_000);
    expect(() => roundToUnit(1, 0)).toThrow(RangeError);
  });
});
