// 画面（app）のための Command の組み立て（docs/design/app-screens.md 4章）。
// 表示用データの ID はただの文字列なので、ブランド型の ID に変えるのはここだけにする。
import type { Command } from "@capital-inc/application";
import {
  type BrandId,
  type CompanyId,
  type EquipmentTypeId,
  type Financing,
  type ManagerId,
  type PropertyId,
  type StoreId,
  type StoreOpeningPlan,
  type Tier,
  yen,
} from "@capital-inc/domain";

// 表示用データから来た文字列を、その ID として扱う（表示用データは GameState の ID をそのまま文字列にしている）
export const ids = {
  store: (s: string) => s as StoreId,
  property: (s: string) => s as PropertyId,
  manager: (s: string) => s as ManagerId,
  company: (s: string) => s as CompanyId,
  brand: (s: string) => s as BrandId,
  equipmentType: (s: string) => s as EquipmentTypeId,
};

/** 出店の画面で選んだもの（文字列の ID）。 */
export interface OpeningPlanInput {
  readonly companyId: string;
  readonly propertyId: string;
  readonly brandId: string;
  readonly equipment: Readonly<
    Record<string, { readonly tier: Tier; readonly financing: Financing }>
  >;
  readonly interiorTier: Tier;
  readonly exteriorTier: Tier;
  readonly seats: number;
}

export function toOpeningPlan(input: OpeningPlanInput): StoreOpeningPlan {
  return {
    companyId: ids.company(input.companyId),
    propertyId: ids.property(input.propertyId),
    brandId: ids.brand(input.brandId),
    equipment: Object.fromEntries(
      Object.entries(input.equipment).map(([k, v]) => [ids.equipmentType(k), v]),
    ),
    interiorTier: input.interiorTier,
    exteriorTier: input.exteriorTier,
    seats: input.seats,
  };
}

export const commands = {
  openStore(input: OpeningPlanInput): Command {
    return { type: "openStore", ...toOpeningPlan(input) };
  },
  setPriceLevel(storeId: string, priceLevel: number): Command {
    return { type: "setPriceLevel", storeId: ids.store(storeId), priceLevel };
  },
  setStaffCount(storeId: string, count: number): Command {
    return { type: "setStaffCount", storeId: ids.store(storeId), count };
  },
  /** お金は yen() で整数か確かめてから Command にする（整数でなければ例外）。 */
  setHourlyWage(storeId: string, hourlyWage: number): Command {
    return { type: "setHourlyWage", storeId: ids.store(storeId), hourlyWage: yen(hourlyWage) };
  },
  appointManager(storeId: string, candidateId: string): Command {
    return {
      type: "appointManager",
      storeId: ids.store(storeId),
      candidateId: ids.manager(candidateId),
    };
  },
  assignManager(storeId: string, managerId: string): Command {
    return {
      type: "assignManager",
      storeId: ids.store(storeId),
      managerId: ids.manager(managerId),
    };
  },
  dismissManager(managerId: string): Command {
    return { type: "dismissManager", managerId: ids.manager(managerId) };
  },
  setManagerSalary(managerId: string, weeklySalary: number): Command {
    return {
      type: "setManagerSalary",
      managerId: ids.manager(managerId),
      weeklySalary: yen(weeklySalary),
    };
  },
  setDelegation(storeId: string, duty: "staffCount" | "priceLevel", delegated: boolean): Command {
    return { type: "setDelegation", storeId: ids.store(storeId), duty, delegated };
  },
  closeStore(storeId: string): Command {
    return { type: "closeStore", storeId: ids.store(storeId) };
  },
};
