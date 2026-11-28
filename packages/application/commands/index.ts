import type { CommandContext, GameState } from "@capital-inc/domain";
import type { Command, CommandResult } from "../contracts";
import { applyOpenStore } from "./open-store";

function notImplemented(type: Command["type"]): never {
  // まだ詳細設計が承認されていない操作。画面から送れないようにしておく
  throw new Error(`まだ作っていない操作: ${type}`);
}

/**
 * プレイヤー（と bot）の操作を処理する（architecture 5.2）。
 * switch の網羅チェックで、Command を足したときの処理の漏れを型で止める。
 */
export function applyCommand(state: GameState, cmd: Command, ctx: CommandContext): CommandResult {
  switch (cmd.type) {
    case "openStore":
      return applyOpenStore(state, cmd, ctx);
    case "startRenovation":
    case "closeStore":
    case "setPriceLevel":
    case "setStaffCount":
    case "setHourlyWage":
    case "appointManager":
    case "assignManager":
    case "dismissManager":
    case "setManagerSalary":
    case "setDelegation":
      return notImplemented(cmd.type);
    default: {
      const unreachable: never = cmd;
      return unreachable;
    }
  }
}
