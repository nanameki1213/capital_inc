// その週の現金の動きと CF の記録（docs/design/store-construction.md 5章）。
import type {
  Company,
  CompanyWeekCashFlow,
  GameState,
  MasterData,
  Store,
  SystemOutput,
  TickContext,
} from "../contracts";
import { addYen, subYen, type Yen, ZERO_YEN } from "../shared/money";
import { entriesOf, recordFrom, valuesOf } from "../shared/record";
import type { Week } from "../shared/week";
import { cashExpenses } from "./pl";

/**
 * その週に工事を始めた店なら、出店のときに払った前金と工事代。
 * 工事を始めた週は「開店の週 − 工事の週数」で決まる。store/ の constructionStartedAt と同じ決まりだが、
 * 機能フォルダどうしは import しないので、ここにも置いている（architecture 5.1）。
 */
function openingSpending(store: Store, week: Week, content: MasterData): Yen {
  const opensAt = store.status.kind === "constructing" ? store.status.completesAt : store.openedAt;
  if (opensAt === null || opensAt - content.rules.constructionWeeks !== week) return ZERO_YEN;
  const pl = store.plHistory.find((p) => p.week === week);
  const purchased = [
    ...valuesOf(store.equipment).flatMap((slot) =>
      slot.holding.kind === "purchased" ? [slot.holding.asset] : [],
    ),
    ...store.interior.assets,
    ...store.exterior.assets,
    ...store.seats.assets,
  ];
  return addYen(pl?.sga.upfrontFee ?? ZERO_YEN, ...purchased.map((a) => a.acquisitionCost));
}

/**
 * その週に閉店した店なら、買った設備を帳簿の額で売ったお金（#73 の 4章）。store/ の closingCost と
 * 同じ決まりだが、機能フォルダどうしは import しないので、ここにも置いている（architecture 5.1）。
 */
function equipmentSaleOnClosing(store: Store, week: Week): Yen {
  if (store.status.kind !== "closed" || store.status.at !== week) return ZERO_YEN;
  return addYen(
    ...valuesOf(store.equipment).flatMap((slot) =>
      slot.holding.kind === "purchased"
        ? [subYen(slot.holding.asset.acquisitionCost, slot.holding.asset.depreciatedTotal)]
        : [],
    ),
  );
}

function settleCompany(
  company: Company,
  stores: readonly Store[],
  unassignedSalaries: Yen,
  week: Week,
  content: MasterData,
): Company {
  let cashIn = ZERO_YEN;
  let expenses = ZERO_YEN;
  let spending = ZERO_YEN;
  for (const store of stores) {
    const pl = store.plHistory.find((p) => p.week === week);
    if (pl !== undefined) {
      cashIn = addYen(cashIn, pl.sales);
      expenses = addYen(expenses, cashExpenses(pl));
    }
    spending = addYen(spending, openingSpending(store, week, content));
    cashIn = addYen(cashIn, equipmentSaleOnClosing(store, week));
  }
  // どの店にも置かれていない店長の給料は、店舗損益計算書に載らないので、会社の現金から払う（#63 の 5章）
  expenses = addYen(expenses, unassignedSalaries);
  // 前金と工事代は出店を決めたときに現金から引いてあるので、ここでは費用の支払いだけを動かす
  const endingCash = subYen(addYen(company.cash, cashIn), expenses);
  const record: CompanyWeekCashFlow = {
    week,
    cashIn,
    cashOut: addYen(expenses, spending),
    endingCash,
  };
  return { ...company, cash: endingCash, cashFlowHistory: [...company.cashFlowHistory, record] };
}

/**
 * 会社ごとに、その週の店舗損益計算書から現金を動かし、CF の記録を足す。financeSystem で呼ぶ。
 * 現金がマイナスになっても止めない（猶予と倒産は別の詳細設計：#47 の未決事項3）。
 */
export function settleWeek(state: GameState, ctx: TickContext): SystemOutput {
  const storesByCompany = new Map<string, Store[]>();
  for (const store of valuesOf(state.stores)) {
    const list = storesByCompany.get(store.companyId) ?? [];
    list.push(store);
    storesByCompany.set(store.companyId, list);
  }
  const companies = entriesOf(state.companies).map(([id, company]): [typeof id, Company] => [
    id,
    settleCompany(
      company,
      storesByCompany.get(id) ?? [],
      addYen(
        ...valuesOf(state.managers)
          .filter((m) => m.companyId === id && m.storeId === null)
          .map((m) => m.weeklySalary),
      ),
      state.week,
      ctx.content,
    ),
  ]);
  return { state: { ...state, companies: recordFrom(companies) }, events: [] };
}
