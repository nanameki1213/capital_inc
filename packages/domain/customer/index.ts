import type { System } from "../contracts";
import { computeVisits } from "./visits";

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

/** 評判。まだ何もしない（#53 で作る）。 */
export const reputationSystem: System = (state) => ({ state, events: [] });
