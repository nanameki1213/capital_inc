// system と Command に渡す前提（docs/design/contracts.md 8章）。
import type { RngState } from "../shared/random";
import type { GameEvent } from "./events";
import type { MasterData } from "./master-data";
import type { GameState } from "./state";

export interface TickContext {
  readonly content: MasterData;
  /** その system 専用の乱数。application の tick が deriveRng で作って渡す。 */
  readonly rng: RngState;
}

export interface CommandContext {
  readonly content: MasterData;
}

export interface SystemOutput {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
}

/** 各機能がティックごとに公開する関数の形（architecture 5.1）。 */
export type System = (state: GameState, ctx: TickContext) => SystemOutput;
