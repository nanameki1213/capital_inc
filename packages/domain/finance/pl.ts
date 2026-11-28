// 店舗損益計算書の各段の利益（docs/design/contracts.md 5章、E2）。記録には持たず、ここで計算する。
import type { StoreWeekPl } from "../contracts";
import { addYen, subYen, type Yen } from "../shared/money";

/** 売上総利益 ＝ 売上 − 売上原価。 */
export function grossProfit(pl: StoreWeekPl): Yen {
  return subYen(pl.sales, pl.costOfSales.ingredients);
}

/** 販売費及び一般管理費の合計。 */
export function totalSga(pl: StoreWeekPl): Yen {
  const s = pl.sga;
  return addYen(
    s.staffWages,
    s.managerSalary,
    s.rent,
    s.depreciation,
    s.lease,
    s.upfrontFee,
    s.other,
  );
}

/** 営業利益 ＝ 売上総利益 − 販管費。 */
export function operatingProfit(pl: StoreWeekPl): Yen {
  return subYen(grossProfit(pl), totalSga(pl));
}

/** 純利益 ＝ 営業利益 − 特別損失。税金は入れない。 */
export function netProfit(pl: StoreWeekPl): Yen {
  const x = pl.extraordinaryLosses;
  return subYen(operatingProfit(pl), addYen(x.leasePenalty, x.lossOnSale, x.writeOff));
}

/**
 * その週に現金で払う費用（設計 store-construction.md 5章）。
 * 減価償却費・売却損・閉店のときの帳簿の残りは現金が出ていかないので入れない。
 * 前金は出店を決めたときに払い済みなので入れない。
 */
export function cashExpenses(pl: StoreWeekPl): Yen {
  const s = pl.sga;
  return addYen(
    pl.costOfSales.ingredients,
    s.staffWages,
    s.managerSalary,
    s.rent,
    s.lease,
    s.other,
    pl.extraordinaryLosses.leasePenalty,
  );
}
