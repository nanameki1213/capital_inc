import {
  addWeeks,
  deriveRng,
  type GameEvent,
  type GameState,
  type MasterData,
} from "@capital-inc/domain";
import { TICK_SYSTEMS, type NamedSystem } from "./systems";

export interface Result {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
}

/** tick と advance に渡す前提。乱数は system ごとに tick が作る（contracts.md 8章）。 */
export interface SimulationContext {
  readonly content: MasterData;
}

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

/** 1週間進める。systems を決まった順に呼んだあと、週を1つ進める。同期処理（coding-rules 6章）。 */
export function tick(state: GameState, ctx: SimulationContext): Result {
  const result = runSystems(TICK_SYSTEMS, state, ctx);
  return {
    state: { ...result.state, week: addWeeks(result.state.week, 1) },
    events: result.events,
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
