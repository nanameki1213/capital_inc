// bot の「したいこと」（docs/design/bots.md 1章）。application の Command の一部と同じ形にしてあり、
// application はそのまま Command として applyCommand に通す（プレイヤーと同じチェックを通る）。
import type {
  BrandId,
  CompanyId,
  DelegatedDuty,
  EquipmentTypeId,
  Financing,
  ManagerId,
  PropertyId,
  StoreId,
  Tier,
} from "../contracts";

export type BotAction =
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
  | { readonly type: "closeStore"; readonly storeId: StoreId }
  | { readonly type: "setPriceLevel"; readonly storeId: StoreId; readonly priceLevel: number }
  | { readonly type: "appointManager"; readonly storeId: StoreId; readonly candidateId: ManagerId }
  | {
      readonly type: "setDelegation";
      readonly storeId: StoreId;
      readonly duty: DelegatedDuty;
      readonly delegated: boolean;
    };
