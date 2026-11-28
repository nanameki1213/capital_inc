// 数字の整形（docs/design/presenters.md 2章）。お金の表示はここだけで行う（architecture 5.3）。

const MINUS = "−"; // マイナスは全角の「−」で書く

function groupDigits(n: number): string {
  return String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function sign(n: number): string {
  return n < 0 ? MINUS : "";
}

/** 円の3桁区切り（例：1,234,567円）。店舗損益計算書の表の中で使う。 */
export function yenExact(n: number): string {
  return `${sign(n)}${groupDigits(Math.abs(n))}円`;
}

/** 短いお金の表示（例：9,800円、58.3万円、1,234万円、1.23億円）。見出し・地図・カードで使う。 */
export function yenShort(n: number): string {
  const abs = Math.abs(n);
  if (abs < 10_000) return yenExact(n);
  if (abs < 10_000_000) return `${sign(n)}${(abs / 10_000).toFixed(1)}万円`;
  if (abs < 100_000_000) return `${sign(n)}${groupDigits(Math.round(abs / 10_000))}万円`;
  return `${sign(n)}${(abs / 100_000_000).toFixed(2)}億円`;
}

/** 割合（例：0.251 → 25.1%）。 */
export function percent(rate: number): string {
  return `${sign(rate)}${(Math.abs(rate) * 100).toFixed(1)}%`;
}

/** 差（例：+12,000円、−3,500円）。 */
export function signedYen(n: number): string {
  return n > 0 ? `+${yenExact(n)}` : yenExact(n);
}

/** 期限（例：あと3週）。 */
export function weeksLeft(n: number): string {
  return `あと${String(n)}週`;
}

/** 大きな人数（例：12,340人）。 */
export function people(n: number): string {
  return `${groupDigits(n)}人`;
}
