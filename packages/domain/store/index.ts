import type { System } from "../contracts";
import { progressConstruction } from "./construction";
import { refreshListings } from "./listings";

export { equipmentTypesOf, purchasedAsset, purchasedEquipment, tierIndex } from "./assets";
export { constructionStartedAt, constructionWeekPl, progressConstruction } from "./construction";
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
 * 工事の進み方（#47）のあとに、物件の入れ替わり（#45）を行う。営業の計算は客の来店の詳細設計で足す。
 */
export const storeOperationSystem: System = (state, ctx) => {
  const constructed = progressConstruction(state, ctx);
  return { state: refreshListings(constructed.state, ctx), events: constructed.events };
};
