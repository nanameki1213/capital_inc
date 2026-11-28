import type { System } from "../contracts";
import { settleWeek } from "./settlement";
import { updateSolvency } from "./solvency";

export { cashExpenses, grossProfit, netProfit, operatingProfit, totalSga } from "./pl";
export { settleWeek } from "./settlement";
export { nextSolvency, updateSolvency } from "./solvency";

/** お金。1ティックの6番目（最後）に呼ばれる。現金の動きと CF の記録（#47）→ 猶予と倒産の判定（#76）。 */
export const financeSystem: System = (state, ctx) => {
  const settled = settleWeek(state, ctx);
  const judged = updateSolvency(settled.state, ctx);
  return { state: judged.state, events: [...settled.events, ...judged.events] };
};
