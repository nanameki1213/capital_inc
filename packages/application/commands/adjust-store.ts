import {
  type CommandContext,
  type GameState,
  setHourlyWage,
  setPriceLevel,
  setStaffCount,
} from "@capital-inc/domain";
import type { Command, CommandResult } from "../contracts";

// 店の調整（docs/design/store-adjustments.md）。domain の関数を呼ぶだけ。
// domain のエラーは CommandError の一部と同じ形なので、そのまま渡せる。

export function applySetPriceLevel(
  state: GameState,
  cmd: Extract<Command, { type: "setPriceLevel" }>,
  ctx: CommandContext,
): CommandResult {
  return setPriceLevel(state, cmd.storeId, cmd.priceLevel, "owner", ctx.content);
}

export function applySetStaffCount(
  state: GameState,
  cmd: Extract<Command, { type: "setStaffCount" }>,
  ctx: CommandContext,
): CommandResult {
  return setStaffCount(state, cmd.storeId, cmd.count, "owner", ctx.content);
}

export function applySetHourlyWage(
  state: GameState,
  cmd: Extract<Command, { type: "setHourlyWage" }>,
  ctx: CommandContext,
): CommandResult {
  return setHourlyWage(state, cmd.storeId, cmd.hourlyWage, ctx.content);
}
