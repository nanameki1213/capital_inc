import type { System } from "../contracts";
import { updateReputation } from "./reputation";
import { computeVisits } from "./visits";

export { nextReputation, updateReputation } from "./reputation";
export {
  baseDemand,
  capacityOf,
  competitionShare,
  computeVisits,
  effectivePrice,
  satisfactionOf,
  visitsOf,
  type Capacity,
  type WeeklyVisits,
} from "./visits";

/** 客の来店。1ティックの2番目に呼ばれる（#51）。 */
export const customerVisitSystem: System = computeVisits;

/** 評判。1ティックの5番目に呼ばれる（#53）。 */
export const reputationSystem: System = (state, ctx) => ({
  state: updateReputation(state, ctx),
  events: [],
});
