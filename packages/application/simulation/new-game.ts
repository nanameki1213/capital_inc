import { createInitialState, type GameState, type MasterData } from "@capital-inc/domain";

/** 新しいゲームを始める（app は domain を import できないので、application から渡す：docs/design/app-screens.md 3章）。 */
export function newGame(seed: number, content: MasterData): GameState {
  return createInitialState(seed, content);
}
