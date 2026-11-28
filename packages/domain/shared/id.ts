/**
 * 通し番号から ID の文字列を作る（例："store-12"）。乱数を使わないので、同じ操作なら同じ ID になる
 * （docs/design/contracts.md 2章）。ブランド型への変換は、呼び出す側で行う。
 */
export function takeIdSeq(
  state: { readonly nextIdSeq: number },
  prefix: string,
): { readonly id: string; readonly nextIdSeq: number } {
  return { id: `${prefix}-${String(state.nextIdSeq)}`, nextIdSeq: state.nextIdSeq + 1 };
}

/** 数を unit の倍数に四捨五入する（物件の家賃を1,000円単位に、など）。 */
export function roundToUnit(value: number, unit: number): number {
  if (!(unit > 0)) {
    throw new RangeError(`単位は正の数: ${String(unit)}`);
  }
  return Math.round(value / unit) * unit;
}
