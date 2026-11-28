// presenters の中で使う小さな道具。ゲームのルールは計算しない（読み出すだけ）。
import {
  type Company,
  type CompanyId,
  type FormatDef,
  type GameState,
  lookup,
  type MasterData,
  type Property,
  type Store,
  type StoreId,
  type StoreWeekPl,
  valuesOf,
} from "@capital-inc/domain";
import { TEXTS } from "./texts";

export function playerCompany(state: GameState): Company {
  const holding = lookup(state.holdings, state.playerHoldingId);
  const companyId = holding?.companyIds[0];
  const company = companyId === undefined ? undefined : lookup(state.companies, companyId);
  if (company === undefined) throw new Error("プレイヤーの会社がない");
  return company;
}

export function companyName(company: Company): string {
  return company.name === "" ? TEXTS.playerCompanyFallback : company.name;
}

export function storeOf(state: GameState, storeId: StoreId): Store {
  const store = lookup(state.stores, storeId);
  if (store === undefined) throw new Error(`店がない: ${storeId}`);
  return store;
}

export function propertyOf(state: GameState, store: Store): Property {
  const property = lookup(state.properties, store.propertyId);
  if (property === undefined) throw new Error(`物件がない: ${store.propertyId}`);
  return property;
}

export function formatOf(state: GameState, content: MasterData, store: Store): FormatDef {
  const brand = lookup(state.brands, store.brandId);
  const format = brand === undefined ? undefined : lookup(content.formats, brand.formatId);
  if (format === undefined) throw new Error(`業態がない: ${store.brandId}`);
  return format;
}

/** 店の名前（例：「ひだまり珈琲 駅前店」）。 */
export function storeName(state: GameState, content: MasterData, store: Store): string {
  const brand = lookup(state.brands, store.brandId);
  const property = lookup(state.properties, store.propertyId);
  const where = property === undefined ? "" : ` ${locationNameOf(property, content)}店`;
  return `${brand?.name ?? ""}${where}`;
}

export function locationNameOf(property: Property, content: MasterData): string {
  return lookup(content.locationKinds, property.locationKindId)?.name ?? property.locationKindId;
}

export function storesOfCompany(state: GameState, companyId: CompanyId): Store[] {
  return valuesOf(state.stores)
    .filter((s) => s.companyId === companyId)
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function plOfWeek(store: Store, week: number): StoreWeekPl | undefined {
  return store.plHistory.find((pl) => pl.week === week);
}
