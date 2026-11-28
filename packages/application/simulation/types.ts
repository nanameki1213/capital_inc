import type { GameEvent, GameState, MasterData } from "@capital-inc/domain";

export interface Result {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
}

/** tick と advance に渡す前提。乱数は system ごとに tick が作る（contracts.md 8章）。 */
export interface SimulationContext {
  readonly content: MasterData;
}
