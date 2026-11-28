import { deriveRng, type GameEvent, type GameState, planBotActions } from "@capital-inc/domain";
import { applyCommand } from "../commands";
import type { Command } from "../contracts";
import type { Result, SimulationContext } from "./types";

/**
 * 1ティックの1番目「競合 bot の行動」（docs/design/bots.md 1章）。
 * domain の bot が出した「したいこと」を、プレイヤーと同じ Command として1つずつ通す。
 * 通らなかったもの（お金が足りない、など）は捨てる。
 */
export function runBots(state: GameState, ctx: SimulationContext): Result {
  const actions = planBotActions(state, {
    content: ctx.content,
    rng: deriveRng(state.seed, state.week, "bot"),
  });
  let current = state;
  const events: GameEvent[] = [];
  for (const action of actions) {
    // BotAction は Command の一部と同じ形なので、そのまま Command として通せる
    const cmd: Command = action;
    const result = applyCommand(current, cmd, { content: ctx.content });
    if (result.ok) {
      current = result.state;
      events.push(...result.events);
    }
  }
  return { state: current, events };
}
