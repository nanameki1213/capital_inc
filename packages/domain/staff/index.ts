import type { System } from "../contracts";
import { growManagers, refreshCandidates } from "./managers";
import { updateMorale } from "./morale";

export {
  appointManager,
  assignManager,
  dismissManager,
  generateCandidate,
  growManagers,
  refreshCandidates,
  setManagerSalary,
  type ManagerError,
  type ManagerResult,
} from "./managers";
export { setDelegation, type DelegationError, type DelegationResult } from "./delegation";
export { dismissalShock, moraleTarget, nextMorale, updateMorale, wageEffect } from "./morale";

/** 店員と店長。1ティックの4番目に呼ばれる。士気の動き（#62）→ 店長の育ち方 → 候補の入れ替わり（#63）。 */
export const staffSystem: System = (state, ctx) => ({
  state: refreshCandidates(growManagers(updateMorale(state, ctx), ctx), ctx),
  events: [],
});
