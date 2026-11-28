// 任された店長の判断（docs/design/delegation.md 3章）。storeOperationSystem の最後（物件の入れ替わりの前）で呼ぶ。
// 店長が変えるときは、プレイヤーと同じ setStaffCount / setPriceLevel を by: "delegate" で通す。
import type {
  DelegatedDuty,
  GameEvent,
  GameState,
  MasterData,
  Store,
  StoreWeekPl,
  SystemOutput,
  TickContext,
} from "../contracts";
import { lookup, valuesOf } from "../shared/record";
import type { Week } from "../shared/week";
import { setPriceLevel, setStaffCount } from "./adjustments";

/** 営業利益。finance の operatingProfit と同じ式（機能フォルダどうしは import しないので、ここにも置く）。 */
function operatingProfit(pl: StoreWeekPl): number {
  const s = pl.sga;
  return (
    pl.sales -
    pl.costOfSales.ingredients -
    (s.staffWages + s.managerSalary + s.rent + s.depreciation + s.lease + s.upfrontFee + s.other)
  );
}

const spendOf = (pl: StoreWeekPl) => (pl.customers > 0 ? pl.sales / pl.customers : 0);

/** 任された店長の、その週の判断。変えないときは undefined（設計 3章）。 */
export function delegateDecisions(
  store: Store,
  duties: readonly DelegatedDuty[],
  week: Week,
  content: MasterData,
): { readonly staffCount?: number; readonly priceLevel?: number } {
  const pl = store.plHistory.at(-1);
  if (pl?.week !== week) return {};
  const rules = content.delegate;
  const decision: { staffCount?: number; priceLevel?: number } = {};

  if (duties.includes("staffCount")) {
    // 店長の見立て：人数 × 営業時間 × 1人1時間あたりにさばける客（士気や店長の力は入れない）
    const perStaff = content.rules.operatingHoursPerWeek * content.customers.servePerStaffHour;
    const estimate = store.staff.count * perStaff;
    if (
      pl.lostCustomers > pl.customers * rules.addStaffLostRate &&
      pl.customers + pl.lostCustomers > estimate &&
      // 人手をほぼ使い切っているときだけ増やす。席や設備が詰まりのときは増やさない（#75 の 4章）
      pl.customers >= estimate * 0.9
    ) {
      if (store.staff.count < content.rules.maxStaffCount)
        decision.staffCount = store.staff.count + 1;
    } else if (
      pl.customers < estimate - perStaff * rules.removeStaffSlack &&
      store.staff.count > 1
    ) {
      decision.staffCount = store.staff.count - 1;
    }
  }

  const opened = store.openedAt ?? week;
  const weeksOpen = week - opened + 1;
  if (
    duties.includes("priceLevel") &&
    weeksOpen >= 2 &&
    weeksOpen % rules.priceReviewEveryWeeks === 0
  ) {
    const prev = store.plHistory.at(-2);
    const { min, max, step } = content.rules.priceLevel;
    let move = 0;
    if (pl.lostCustomers > pl.customers * rules.raisePriceLostRate) {
      move = step;
    } else if (
      pl.lostCustomers === 0 &&
      prev !== undefined &&
      operatingProfit(pl) < operatingProfit(prev)
    ) {
      // 前回の向きは客単価の差から読む（価格の水準に比例する）。前回がわからなければ下げる
      const lastMove = Math.sign(spendOf(pl) - spendOf(prev));
      move = lastMove > 0 ? -step : lastMove < 0 ? step : -step;
    }
    const target = Math.min(max, Math.max(min, store.priceLevel + move));
    if (target !== store.priceLevel) decision.priceLevel = target;
  }
  return decision;
}

/** 任された店ごとに、店長が人数と価格を調整する。 */
export function runDelegates(state: GameState, ctx: TickContext): SystemOutput {
  let current = state;
  const events: GameEvent[] = [];
  const delegations = valuesOf(state.delegations).sort((a, b) => a.id.localeCompare(b.id));
  for (const d of delegations) {
    const store = lookup(current.stores, d.scope.storeId);
    if (store?.status.kind !== "open" || store.openedAt === null || store.openedAt > state.week)
      continue;
    if (store.managerId !== d.delegate.managerId) continue;
    const decision = delegateDecisions(store, d.duties, state.week, ctx.content);
    if (decision.staffCount !== undefined) {
      const r = setStaffCount(current, store.id, decision.staffCount, "delegate", ctx.content);
      if (r.ok) {
        current = r.state;
        events.push(...r.events);
      }
    }
    if (decision.priceLevel !== undefined) {
      const r = setPriceLevel(current, store.id, decision.priceLevel, "delegate", ctx.content);
      if (r.ok) {
        current = r.state;
        events.push(...r.events);
      }
    }
  }
  return { state: current, events };
}
