// domain の入口。application はここからだけ import する。
export type * from "./contracts";
export * from "./shared";
export { createInitialState } from "./initial-state";
export { planBotActions, type BotAction } from "./bot";
export {
  customerVisitSystem,
  reputationSystem,
  baseDemand,
  capacityOf,
  effectivePrice,
  type Capacity,
} from "./customer";
export { perCustomer, equipmentTypesOf, tierIndex, cellOf, cellsOfKind, type Cell } from "./store";
export {
  storeOperationSystem,
  openingCost,
  startStoreConstruction,
  closeStore,
  closingCost,
  type ClosingCost,
  setHourlyWage,
  setPriceLevel,
  setStaffCount,
  type AdjustmentError,
  type OpeningCost,
  type StoreOpeningError,
  type StoreOpeningPlan,
} from "./store";
export {
  staffSystem,
  appointManager,
  assignManager,
  dismissManager,
  setManagerSalary,
  setDelegation,
  type DelegationError,
  type ManagerError,
} from "./staff";
export {
  financeSystem,
  grossProfit,
  operatingProfit,
  netProfit,
  totalSga,
  cashExpenses,
} from "./finance";
export { menuSystem } from "./menu";
export { paperSystem } from "./paper";
export { productionSystem } from "./production";
export { corporateSystem } from "./corporate";
export { delegationSystem } from "./delegation";
export { synergySystem } from "./synergy";
