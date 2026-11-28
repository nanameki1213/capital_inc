import type { System } from "../contracts";
import { updateMorale } from "./morale";

export { dismissalShock, moraleTarget, nextMorale, updateMorale, wageEffect } from "./morale";

/** 店員と店長。1ティックの4番目に呼ばれる。いまは士気の動き（#62）。 */
export const staffSystem: System = (state, ctx) => ({
  state: updateMorale(state, ctx),
  events: [],
});
