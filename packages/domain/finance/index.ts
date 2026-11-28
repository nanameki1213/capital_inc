import type { System } from "../contracts";
import { settleWeek } from "./settlement";

export { cashExpenses, grossProfit, netProfit, operatingProfit, totalSga } from "./pl";
export { settleWeek } from "./settlement";

/** お金。1ティックの6番目（最後）に呼ばれる。いまは現金の動きと CF の記録（#47）。 */
export const financeSystem: System = settleWeek;
