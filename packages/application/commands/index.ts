import type { CommandContext, GameState } from "@capital-inc/domain";
import type { Command, CommandResult } from "../contracts";
import { applySetHourlyWage, applySetPriceLevel, applySetStaffCount } from "./adjust-store";
import {
  applyAppointManager,
  applyAssignManager,
  applyDismissManager,
  applySetManagerSalary,
} from "./managers";
import { applyCloseStore } from "./close-store";
import { applySetDelegation } from "./delegation";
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
    case "setPriceLevel":
      return applySetPriceLevel(state, cmd, ctx);
    case "setStaffCount":
      return applySetStaffCount(state, cmd, ctx);
    case "setHourlyWage":
      return applySetHourlyWage(state, cmd, ctx);
    case "appointManager":
      return applyAppointManager(state, cmd);
    case "assignManager":
      return applyAssignManager(state, cmd);
    case "dismissManager":
      return applyDismissManager(state, cmd, ctx);
    case "setManagerSalary":
      return applySetManagerSalary(state, cmd, ctx);
    case "setDelegation":
      return applySetDelegation(state, cmd);
    case "closeStore":
      return applyCloseStore(state, cmd);
    case "startRenovation":
      return notImplemented(cmd.type);
    default: {
      const unreachable: never = cmd;
      return unreachable;
    }
  }
}
