import type { Brand } from "./brand";

/** ゲームを始めてからの週。0 から数える（1ティック＝1週間：architecture 7章）。 */
export type Week = Brand<number, "Week">;

export function week(n: number): Week {
  if (!Number.isSafeInteger(n) || n < 0) {
    throw new RangeError(`週は 0 以上の整数: ${String(n)}`);
  }
  // 検証を通った数だけを Week として扱うため、ここだけでアサーションを使う。
  return n as Week;
}

export function addWeeks(w: Week, n: number): Week {
  return week(w + n);
}
