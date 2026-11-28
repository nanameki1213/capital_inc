import { useSyncExternalStore } from "react";
import type { GameController, GameSnapshot } from "./controller";

/** ゲームの表示用データを React で読む。Command や「次の週へ」のたびに描きなおす。 */
export function useGame(game: GameController): GameSnapshot {
  return useSyncExternalStore(game.subscribe, game.getSnapshot);
}
