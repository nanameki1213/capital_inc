import { type GameState, setDelegation } from "@capital-inc/domain";
import type { Command, CommandResult } from "../contracts";

/** 任せる切り替え（docs/design/delegation.md 2章）。domain の関数を呼ぶだけ。 */
export function applySetDelegation(
  state: GameState,
  cmd: Extract<Command, { type: "setDelegation" }>,
): CommandResult {
  return setDelegation(state, cmd.storeId, cmd.duty, cmd.delegated);
}
