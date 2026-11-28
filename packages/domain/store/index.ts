import type { System } from "../contracts";
import { progressConstruction } from "./construction";
import { runDelegates } from "./delegates";
import { refreshListings } from "./listings";
import { operateOpenStores } from "./operation";

export {
  setHourlyWage,
  setPriceLevel,
  setStaffCount,
  type AdjustmentError,
  type AdjustmentResult,
} from "./adjustments";
export { equipmentTypesOf, purchasedAsset, purchasedEquipment, tierIndex } from "./assets";
export { constructionStartedAt, constructionWeekPl, progressConstruction } from "./construction";
export { chargeLease, depreciate, operateOpenStores, perCustomer } from "./operation";
export { delegateDecisions, runDelegates } from "./delegates";
export { fillListings, generateProperty, refreshListings, type Position } from "./listings";
export {
  openingCost,
  startStoreConstruction,
  type OpeningCost,
  type StoreOpeningError,
  type StoreOpeningPlan,
  type StoreOpeningResult,
} from "./opening";

/**
 * 店舗の運営（売上と費用）。1ティックの3番目に呼ばれる。
 * 工事の進み方（#47）→ 営業の売上と費用（#52）→ 任された店長の判断（#64）→ 物件の入れ替わり（#45）の順に行う。
 */
export const storeOperationSystem: System = (state, ctx) => {
  const constructed = progressConstruction(state, ctx);
  const operated = operateOpenStores(constructed.state, ctx);
  const delegated = runDelegates(operated.state, ctx);
  return {
    state: refreshListings(delegated.state, ctx),
    events: [...constructed.events, ...operated.events, ...delegated.events],
  };
};
