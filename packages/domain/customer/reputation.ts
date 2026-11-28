// 評判（docs/design/reputation.md）。1ティックの5番目で呼ぶ。
import type { CustomerModelDef, GameState, Score, Store, TickContext } from "../contracts";
import { entriesOf, recordFrom } from "../shared/record";

/**
 * その週の満足度で、評判を1週分動かす。評判は満足度に近づき、上がるのは遅く、下がるのは速い（#15）。
 * その週に客がいなければ動かさない。小数のまま持ち、0〜100に収める。
 */
export function nextReputation(
  reputation: Score,
  satisfaction: Score,
  customers: number,
  model: CustomerModelDef,
): Score {
  if (customers <= 0) return reputation;
  const rate = satisfaction > reputation ? model.reputation.riseRate : model.reputation.fallRate;
  return Math.min(100, Math.max(0, reputation + (satisfaction - reputation) * rate));
}

/** 開店している店ごとに、その週の記録の満足度から評判を動かす。 */
export function updateReputation(state: GameState, ctx: TickContext): GameState {
  const stores = entriesOf(state.stores).map(([id, store]): [typeof id, Store] => {
    const pl = store.plHistory.at(-1);
    if (store.status.kind !== "open" || pl?.week !== state.week) return [id, store];
    return [
      id,
      {
        ...store,
        reputation: nextReputation(
          store.reputation,
          pl.satisfaction.overall,
          pl.customers,
          ctx.content.customers,
        ),
      },
    ];
  });
  return { ...state, stores: recordFrom(stores) };
}
