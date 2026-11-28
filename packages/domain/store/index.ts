import type { System } from "../contracts";
import { closeBankruptStores, closeOutStores } from "./closing";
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
export {
  closeBankruptStores,
  closeOutStores,
  closeStore,
  closingCost,
  type ClosingCost,
  type ClosingError,
  type ClosingResult,
} from "./closing";
export { constructionStartedAt, constructionWeekPl, progressConstruction } from "./construction";
export { chargeLease, depreciate, operateOpenStores, perCustomer } from "./operation";
export { delegateDecisions, runDelegates } from "./delegates";
export { cellOf, cellsOfKind, type Cell } from "./town-layout";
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
 * 倒産した会社の店を閉める（#76）→ 工事の進み方（#47）→ 閉店した店の締め（#73）→ 営業の売上と費用（#52）→ 任された店長の判断（#64）→ 物件の入れ替わり（#45）の順に行う。
 */
export const storeOperationSystem: System = (state, ctx) => {
  const bankrupt = closeBankruptStores(state);
  const constructed = progressConstruction(bankrupt.state, ctx);
  const closed = closeOutStores(constructed.state, ctx);
  const operated = operateOpenStores(closed.state, ctx);
  const delegated = runDelegates(operated.state, ctx);
  return {
    state: refreshListings(delegated.state, ctx),
    events: [
      ...bankrupt.events,
      ...constructed.events,
      ...closed.events,
      ...operated.events,
      ...delegated.events,
    ],
  };
};
