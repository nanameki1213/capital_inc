import { type CommandContext, type GameState, startStoreConstruction } from "@capital-inc/domain";
import type { Command, CommandResult } from "../contracts";

/** 出店（docs/design/store-opening.md）。domain の関数を呼び、エラーを Command のエラーに置き換えるだけ。 */
export function applyOpenStore(
  state: GameState,
  cmd: Extract<Command, { type: "openStore" }>,
  ctx: CommandContext,
): CommandResult {
  const result = startStoreConstruction(
    state,
    {
      companyId: cmd.companyId,
      propertyId: cmd.propertyId,
      brandId: cmd.brandId,
      equipment: cmd.equipment,
      interiorTier: cmd.interiorTier,
      exteriorTier: cmd.exteriorTier,
      seats: cmd.seats,
    },
    ctx.content,
  );
  // domain のエラーは CommandError の一部と同じ形なので、そのまま渡せる
  return result;
}
