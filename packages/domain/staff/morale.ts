// 士気の動き（docs/design/morale.md）。1ティックの4番目で呼ぶ。
import type {
  GameState,
  Manager,
  MasterData,
  MoraleRulesDef,
  Score,
  Store,
  TickContext,
} from "../contracts";
import { entriesOf, lookup, recordFrom } from "../shared/record";

const clamp = (v: number, rules: MoraleRulesDef): Score =>
  Math.min(rules.max, Math.max(rules.min, v));

/** 時給の効き。上げるほど鈍り、下げるとまっすぐ下がる（設計 2章）。ratio は時給 ÷ 相場。 */
export function wageEffect(ratio: number, rules: MoraleRulesDef): number {
  return ratio >= 1
    ? rules.wageBonusMax * (1 - Math.exp(-(ratio - 1) / rules.wageBonusScale))
    : -rules.wagePenaltyPerRate * (1 - ratio);
}

/** 士気が近づく先。時給の高さと、店長の人をまとめる力で決まる。 */
export function moraleTarget(
  store: Store,
  manager: Manager | undefined,
  market: number,
  content: MasterData,
): Score {
  const rules = content.rules.morale;
  const leadership = (manager?.abilities.leadership ?? 0) * rules.leadershipPerPoint;
  return clamp(
    rules.initial + wageEffect(store.staff.hourlyWage / market, rules) + leadership,
    rules,
  );
}

/** 士気を1週分、近づく先に寄せる（設計 3章）。 */
export function nextMorale(morale: Score, target: Score, rules: MoraleRulesDef): Score {
  return clamp(morale + (target - morale) * rules.approachRate, rules);
}

/** 店長を解雇したときに下がる量（設計 4章）。 */
export function dismissalShock(manager: Manager, rules: MoraleRulesDef): number {
  const d = rules.dismissal;
  return Math.min(d.max, d.base + d.perWeek * manager.weeksAsManager);
}

/** 開店している店ごとに、士気を1週分動かす。 */
export function updateMorale(state: GameState, ctx: TickContext): GameState {
  const { content } = ctx;
  const stores = entriesOf(state.stores).map(([id, store]): [typeof id, Store] => {
    if (store.status.kind !== "open") return [id, store];
    const brand = lookup(state.brands, store.brandId);
    const format = brand === undefined ? undefined : lookup(content.formats, brand.formatId);
    if (format === undefined) throw new Error(`店の業態がない: ${store.brandId}`);
    const manager = store.managerId === null ? undefined : lookup(state.managers, store.managerId);
    const target = moraleTarget(store, manager, format.marketHourlyWage, content);
    return [id, { ...store, morale: nextMorale(store.morale, target, content.rules.morale) }];
  });
  return { ...state, stores: recordFrom(stores) };
}
