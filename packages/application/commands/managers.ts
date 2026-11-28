import {
  appointManager,
  assignManager,
  type CommandContext,
  dismissManager,
  type GameState,
  setManagerSalary,
} from "@capital-inc/domain";
import type { Command, CommandResult } from "../contracts";

// 店長の操作（docs/design/managers.md）。domain の関数を呼ぶだけ。

export function applyAppointManager(
  state: GameState,
  cmd: Extract<Command, { type: "appointManager" }>,
): CommandResult {
  return appointManager(state, cmd.storeId, cmd.candidateId);
}

export function applyAssignManager(
  state: GameState,
  cmd: Extract<Command, { type: "assignManager" }>,
): CommandResult {
  return assignManager(state, cmd.storeId, cmd.managerId);
}

export function applyDismissManager(
  state: GameState,
  cmd: Extract<Command, { type: "dismissManager" }>,
  ctx: CommandContext,
): CommandResult {
  return dismissManager(state, cmd.managerId, ctx.content);
}

export function applySetManagerSalary(
  state: GameState,
  cmd: Extract<Command, { type: "setManagerSalary" }>,
  ctx: CommandContext,
): CommandResult {
  return setManagerSalary(state, cmd.managerId, cmd.weeklySalary, ctx.content);
}
