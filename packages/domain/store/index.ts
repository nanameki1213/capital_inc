import type { System } from "../contracts";
import { refreshListings } from "./listings";

export { equipmentTypesOf, purchasedAsset, purchasedEquipment, tierIndex } from "./assets";
export { fillListings, generateProperty, refreshListings, type Position } from "./listings";

/**
 * 店舗の運営（売上と費用）。1ティックの3番目に呼ばれる。
 * いまは物件の入れ替わりだけ。工事の進み方は #47、営業の計算は客の来店の詳細設計で足す。
 */
export const storeOperationSystem: System = (state, ctx) => ({
  state: refreshListings(state, ctx),
  events: [],
});
export {
  openingCost,
  startStoreConstruction,
  type OpeningCost,
  type StoreOpeningError,
  type StoreOpeningPlan,
  type StoreOpeningResult,
} from "./opening";
