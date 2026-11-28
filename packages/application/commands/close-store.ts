import { closeStore, type GameState } from "@capital-inc/domain";
import type { Command, CommandResult } from "../contracts";

/** 閉店（docs/design/store-closing.md）。domain の関数を呼ぶだけ。 */
export function applyCloseStore(
  state: GameState,
  cmd: Extract<Command, { type: "closeStore" }>,
): CommandResult {
  return closeStore(state, cmd.storeId);
}
