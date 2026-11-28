// 猶予と倒産の判定（docs/design/bankruptcy.md 2章）。financeSystem の最後、現金が決まったあとに呼ぶ。
import type { GameEvent, GameState, Solvency, SystemOutput, TickContext } from "../contracts";
import type { Yen } from "../shared/money";
import { entriesOf, recordFrom } from "../shared/record";
import { addWeeks, type Week } from "../shared/week";

/** 週の終わりの現金から、会社の状態を1週分進める。 */
export function nextSolvency(
  solvency: Solvency,
  cash: Yen,
  week: Week,
  graceWeeks: number,
): {
  readonly solvency: Solvency;
  readonly event?: "cashWentNegative" | "solvencyRecovered" | "companyBankrupt";
} {
  switch (solvency.kind) {
    case "bankrupt":
      return { solvency };
    case "solvent":
      return cash < 0
        ? {
            solvency: { kind: "grace", since: week, deadline: addWeeks(week, graceWeeks) },
            event: "cashWentNegative",
          }
        : { solvency };
    case "grace":
      if (cash >= 0) return { solvency: { kind: "solvent" }, event: "solvencyRecovered" };
      if (week >= solvency.deadline)
        return { solvency: { kind: "bankrupt", at: week }, event: "companyBankrupt" };
      return { solvency };
  }
}

/** 会社ごとに、猶予と倒産を判定する。 */
export function updateSolvency(state: GameState, ctx: TickContext): SystemOutput {
  const events: GameEvent[] = [];
  const companies = entriesOf(state.companies)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, company]): [typeof id, typeof company] => {
      const next = nextSolvency(
        company.solvency,
        company.cash,
        state.week,
        ctx.content.rules.graceWeeks,
      );
      if (next.event === "cashWentNegative" && next.solvency.kind === "grace") {
        events.push({
          type: "cashWentNegative",
          week: state.week,
          companyId: id,
          deadline: next.solvency.deadline,
        });
      } else if (next.event === "solvencyRecovered") {
        events.push({ type: "solvencyRecovered", week: state.week, companyId: id });
      } else if (next.event === "companyBankrupt") {
        events.push({ type: "companyBankrupt", week: state.week, companyId: id });
      }
      return [id, { ...company, solvency: next.solvency }];
    });
  return { state: { ...state, companies: recordFrom(companies) }, events };
}
