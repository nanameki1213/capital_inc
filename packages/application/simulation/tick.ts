import { addWeeks, deriveRng, type GameEvent, type GameState } from "@capital-inc/domain";
import { runBots } from "./bots";
import type { Result, SimulationContext } from "./types";

export type { Result, SimulationContext } from "./types";
import { TICK_SYSTEMS, type NamedSystem } from "./systems";

/**
 * systems を順に呼び、前の system が返した状態を次に渡す。起きたことは呼んだ順に並べる。
 * 乱数は「シード・その週・system の名前」から作るので、保存の前後や system を足したあとも同じになる。
 */
export function runSystems(
  systems: readonly NamedSystem[],
  state: GameState,
  ctx: SimulationContext,
): Result {
  let current = state;
  const events: GameEvent[] = [];
  for (const system of systems) {
    const rng = deriveRng(state.seed, state.week, system.name);
    const output = system.run(current, { content: ctx.content, rng });
    current = output.state;
    events.push(...output.events);
  }
  return { state: current, events };
}

/**
 * 1週間進める。1. 競合 bot の行動（runBots）→ 2〜6. systems を決まった順に呼んだあと、週を1つ進める。
 * 同期処理（coding-rules 6章）。
 */
export function tick(state: GameState, ctx: SimulationContext): Result {
  const bots = runBots(state, ctx);
  const result = runSystems(TICK_SYSTEMS, bots.state, ctx);
  return {
    state: { ...result.state, week: addWeeks(result.state.week, 1) },
    events: [...bots.events, ...result.events],
  };
}

/** ticks 週ぶん早送りする。オフライン進行や自動モードで使う（architecture 5.2、5.4）。 */
export function advance(state: GameState, ticks: number, ctx: SimulationContext): Result {
  if (!Number.isSafeInteger(ticks) || ticks < 0) {
    throw new RangeError(`進める週の数は 0 以上の整数: ${String(ticks)}`);
  }
  let current = state;
  const events: GameEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    const result = tick(current, ctx);
    current = result.state;
    events.push(...result.events);
  }
  return { state: current, events };
}
