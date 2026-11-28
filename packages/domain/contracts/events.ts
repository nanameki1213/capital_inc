// 1ティック、または1つの操作で起きたこと（docs/design/contracts.md 4章）。
// 週の結果の画面、新聞（#24）、通知の材料になる。週の売上や利益はイベントにせず、週ごとの記録から読む。
import type { Yen } from "../shared/money";
import type { Week } from "../shared/week";
import type { CompanyId, EquipmentTypeId, ManagerId, StoreId } from "./ids";
import type { RenovationWork } from "./state";

/** 変更したのがプレイヤー（または bot の会社）自身か、任された店長か。 */
export type ChangedBy = "owner" | "delegate";

export type GameEvent =
  // 出店・改装・閉店
  | {
      readonly type: "storeConstructionStarted";
      readonly week: Week;
      readonly storeId: StoreId;
      readonly companyId: CompanyId;
    }
  | {
      readonly type: "storeOpened";
      readonly week: Week;
      readonly storeId: StoreId;
      readonly companyId: CompanyId;
    }
  | {
      readonly type: "renovationStarted";
      readonly week: Week;
      readonly storeId: StoreId;
      readonly work: RenovationWork;
    }
  | {
      readonly type: "renovationCompleted";
      readonly week: Week;
      readonly storeId: StoreId;
      readonly work: RenovationWork;
    }
  | {
      readonly type: "storeClosed";
      readonly week: Week;
      readonly storeId: StoreId;
      readonly companyId: CompanyId;
    }
  // 店の調整
  | {
      readonly type: "priceLevelChanged";
      readonly week: Week;
      readonly storeId: StoreId;
      readonly from: number;
      readonly to: number;
      readonly by: ChangedBy;
    }
  | {
      readonly type: "staffCountChanged";
      readonly week: Week;
      readonly storeId: StoreId;
      readonly from: number;
      readonly to: number;
      readonly by: ChangedBy;
    }
  | {
      readonly type: "hourlyWageChanged";
      readonly week: Week;
      readonly storeId: StoreId;
      readonly from: Yen;
      readonly to: Yen;
    }
  // 店長
  | {
      readonly type: "managerAppointed";
      readonly week: Week;
      readonly managerId: ManagerId;
      readonly storeId: StoreId;
    }
  | {
      readonly type: "managerDismissed";
      readonly week: Week;
      readonly managerId: ManagerId;
      readonly storeId: StoreId | null;
    }
  | {
      readonly type: "managerSalaryChanged";
      readonly week: Week;
      readonly managerId: ManagerId;
      readonly from: Yen;
      readonly to: Yen;
    }
  // リース
  | {
      readonly type: "leaseTerminatedEarly";
      readonly week: Week;
      readonly storeId: StoreId;
      readonly equipmentTypeId: EquipmentTypeId;
      readonly remaining: Yen;
      readonly penalty: Yen;
    }
  | {
      readonly type: "leaseRenewed";
      readonly week: Week;
      readonly storeId: StoreId;
      readonly equipmentTypeId: EquipmentTypeId;
      readonly weeklyPayment: Yen;
    }
  // お金と倒産
  | {
      readonly type: "cashWentNegative";
      readonly week: Week;
      readonly companyId: CompanyId;
      readonly deadline: Week;
    }
  | { readonly type: "solvencyRecovered"; readonly week: Week; readonly companyId: CompanyId }
  | { readonly type: "companyBankrupt"; readonly week: Week; readonly companyId: CompanyId };

export type GameEventType = GameEvent["type"];
