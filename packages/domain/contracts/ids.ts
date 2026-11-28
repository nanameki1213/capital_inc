// ID と、よく使う小さな型（docs/design/contracts.md 2章）。
import type { Brand } from "../shared/brand";

export type HoldingId = Brand<string, "HoldingId">;
export type CompanyId = Brand<string, "CompanyId">;
/** 会社が持つ業態（店の看板）の ID。 */
export type BrandId = Brand<string, "BrandId">;
export type StoreId = Brand<string, "StoreId">;
export type PropertyId = Brand<string, "PropertyId">;
export type TownId = Brand<string, "TownId">;
/** 店長の候補も、雇ったあとも同じ ID。 */
export type ManagerId = Brand<string, "ManagerId">;
export type DelegationId = Brand<string, "DelegationId">;

// マスターデータの ID
export type FormatId = Brand<string, "FormatId">;
export type EquipmentTypeId = Brand<string, "EquipmentTypeId">;
export type MenuCategoryId = Brand<string, "MenuCategoryId">;
export type MenuItemId = Brand<string, "MenuItemId">;
export type LocationKindId = Brand<string, "LocationKindId">;
export type BotPersonalityId = Brand<string, "BotPersonalityId">;
export type TraitTagId = Brand<string, "TraitTagId">;

/** 設備・内装・外装の段階（最低限 / 標準 / 上等 / 最上級）。 */
export type Tier = 1 | 2 | 3 | 4;
/** 0〜100 の値（士気、評判、満足度、店長の能力）。 */
export type Score = number;
export type Financing = "purchase" | "lease";

export interface Range {
  readonly min: number;
  readonly max: number;
}
