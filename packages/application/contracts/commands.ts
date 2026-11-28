// Command（プレイヤーの操作）。オーナー管理。設計：docs/design/contracts.md 7章（#39）。
// bot の会社も同じ Command を出し、同じ処理を通す（11章の6）。
import type {
  BrandId,
  CompanyId,
  DelegatedDuty,
  EquipmentTypeId,
  Financing,
  GameEvent,
  GameState,
  ManagerId,
  PropertyId,
  RenovationWork,
  StoreId,
  Tier,
  Yen,
} from "@capital-inc/domain";

export type Command =
  | {
      readonly type: "openStore";
      readonly companyId: CompanyId;
      readonly propertyId: PropertyId;
      readonly brandId: BrandId;
      readonly equipment: Readonly<
        Record<EquipmentTypeId, { readonly tier: Tier; readonly financing: Financing }>
      >;
      readonly interiorTier: Tier;
      readonly exteriorTier: Tier;
      readonly seats: number;
    }
  | { readonly type: "startRenovation"; readonly storeId: StoreId; readonly work: RenovationWork }
  | { readonly type: "closeStore"; readonly storeId: StoreId }
  | { readonly type: "setPriceLevel"; readonly storeId: StoreId; readonly priceLevel: number }
  | { readonly type: "setStaffCount"; readonly storeId: StoreId; readonly count: number }
  | { readonly type: "setHourlyWage"; readonly storeId: StoreId; readonly hourlyWage: Yen }
  | { readonly type: "appointManager"; readonly storeId: StoreId; readonly candidateId: ManagerId }
  /** 雇っている店長を別の店へ。 */
  | { readonly type: "assignManager"; readonly storeId: StoreId; readonly managerId: ManagerId }
  | { readonly type: "dismissManager"; readonly managerId: ManagerId }
  | { readonly type: "setManagerSalary"; readonly managerId: ManagerId; readonly weeklySalary: Yen }
  | {
      readonly type: "setDelegation";
      readonly storeId: StoreId;
      readonly duty: DelegatedDuty;
      readonly delegated: boolean;
    };

export type CommandType = Command["type"];

/** 受け付けられない操作はエラーで返す（11章の5。architecture 5.2 の書きかえは #41）。 */
export type CommandResult =
  | { readonly ok: true; readonly state: GameState; readonly events: readonly GameEvent[] }
  | { readonly ok: false; readonly error: CommandError };

export type CommandError =
  /** 前金 + 工事代などが払えない。 */
  | { readonly kind: "insufficientCash"; readonly required: Yen; readonly available: Yen }
  | { readonly kind: "propertyUnavailable" }
  /** 工事中・改装中・閉店した店への操作。 */
  | { readonly kind: "storeNotOpen" }
  /** 価格の水準、時給、給料、席の数が幅の外。 */
  | { readonly kind: "outOfRange"; readonly field: string }
  /** 店長がいないのに任せようとした。 */
  | { readonly kind: "noManager" }
  | { readonly kind: "notFound"; readonly id: string }
  | { readonly kind: "bankrupt" };
