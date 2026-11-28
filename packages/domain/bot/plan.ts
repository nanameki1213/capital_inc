// bot の判断（docs/design/bots.md 2〜5章）。状態は変えず、したいことの一覧だけを返す。
// 出店にかかるお金・近さ・純利益の式は store / customer / finance と同じ決まり。機能フォルダどうしは
// import しないので、ここにも同じ式を置いている（architecture 5.1）。
import type {
  BotPersonalityDef,
  Company,
  EquipmentTypeId,
  FormatDef,
  GameState,
  ManagerCandidate,
  MasterData,
  Property,
  Store,
  StoreWeekPl,
  TickContext,
  Tier,
} from "../contracts";
import { keysOf, lookup, valuesOf } from "../shared/record";
import type { Week } from "../shared/week";
import type { BotAction } from "./actions";

function netProfit(pl: StoreWeekPl): number {
  const s = pl.sga;
  const x = pl.extraordinaryLosses;
  return (
    pl.sales -
    pl.costOfSales.ingredients -
    (s.staffWages + s.managerSalary + s.rent + s.depreciation + s.lease + s.upfrontFee + s.other) -
    (x.leasePenalty + x.lossOnSale + x.writeOff)
  );
}

function equipmentTypesOf(format: FormatDef): EquipmentTypeId[] {
  return [...new Set(valuesOf(format.categories).map((c) => c.equipmentTypeId))].sort();
}

/** 出店にかかるお金（#46 の openingCost と同じ決まり。すべて買う・席は広さいっぱい）。 */
function openingCost(
  property: Property,
  format: FormatDef,
  tier: Tier,
  content: MasterData,
): number {
  const i = tier - 1;
  const equipment = equipmentTypesOf(format).reduce(
    (sum, id) => sum + (lookup(content.equipmentTypes, id)?.tiers[i]?.price ?? 0),
    0,
  );
  return (
    property.upfrontFee +
    equipment +
    (content.interiorTiers[i]?.price ?? 0) +
    (content.exteriorTiers[i]?.price ?? 0) +
    property.maxSeats * content.seats.pricePerSeat
  );
}

/** 近くの、同じ業態の開店している店・工事中の店の「近さ」の合計（#51 と同じ近さ）。 */
function crowding(
  property: Property,
  formatId: string,
  state: GameState,
  content: MasterData,
): number {
  const { radius } = content.customers.competition;
  let sum = 0;
  for (const s of valuesOf(state.stores)) {
    if (s.status.kind !== "open" && s.status.kind !== "constructing") continue;
    if (lookup(state.brands, s.brandId)?.formatId !== formatId) continue;
    const there = lookup(state.properties, s.propertyId);
    if (there === undefined || there.townId !== property.townId) continue;
    const d = Math.hypot(
      there.position.x - property.position.x,
      there.position.y - property.position.y,
    );
    sum += Math.max(0, 1 - d / radius);
  }
  return sum;
}

function pickCandidate(
  candidates: readonly ManagerCandidate[],
  p: BotPersonalityDef,
): ManagerCandidate | undefined {
  const avg = (c: ManagerCandidate) =>
    (c.abilities.operations + c.abilities.coaching + c.abilities.leadership) / 3;
  const score = (c: ManagerCandidate) =>
    p.managerPreference === "cheapest"
      ? 0 - c.askingSalary
      : p.managerPreference === "best"
        ? avg(c)
        : avg(c) / c.askingSalary;
  // 点数が同じなら ID の小さいほう（乱数を使わず、同じ状態なら同じ判断にする）
  return [...candidates].sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id))[0];
}

/** 価格の判断（設計 3章）。bot は週の始めに動くので、直近の記録は前の週のもの。 */
function priceDecision(
  store: Store,
  week: Week,
  p: BotPersonalityDef,
  content: MasterData,
): number | undefined {
  if (store.openedAt === null) return undefined;
  // bot が途中で出した店は、標準の価格（100%）で開店する。性格の幅の外なら、まず性格の最初の価格にそろえる
  if (store.priceLevel < p.priceRange.min || store.priceLevel > p.priceRange.max) {
    return Math.min(p.priceRange.max, Math.max(p.priceRange.min, p.priceLevel));
  }
  if (week <= store.openedAt) return undefined;
  if ((week - store.openedAt) % p.priceReviewEveryWeeks !== 0) return undefined;
  const last = store.plHistory.at(-1);
  if (last === undefined) return undefined;
  const step = content.rules.priceLevel.step;
  let target = store.priceLevel;
  const earlier = store.plHistory.at(-5);
  if (last.lostCustomers > last.customers * 0.1) target += step;
  else if (earlier !== undefined && last.customers < earlier.customers * 0.9) target -= step;
  target = Math.min(p.priceRange.max, Math.max(p.priceRange.min, target));
  return target === store.priceLevel ? undefined : target;
}

/** 直近 n 週の純利益がすべてマイナスか。 */
function losingFor(store: Store, n: number): boolean {
  const recent = store.plHistory.slice(-n);
  return recent.length === n && recent.every((pl) => netProfit(pl) < 0);
}

/** 最後に出店した週（工事を始めた週）。最初の店は週0に開店したものとして数える（設計 4章）。 */
function lastOpeningWeek(stores: readonly Store[], content: MasterData): number {
  const weeks = content.rules.constructionWeeks;
  return Math.max(
    0,
    ...stores.map((s) =>
      s.status.kind === "constructing"
        ? s.status.completesAt - weeks
        : Math.max(0, (s.openedAt ?? 0) - weeks),
    ),
  );
}

function planCompany(
  company: Company,
  p: BotPersonalityDef,
  state: GameState,
  content: MasterData,
): BotAction[] {
  const actions: BotAction[] = [];
  const brand = lookup(state.brands, company.brandIds[0] ?? ("" as never));
  const format = brand === undefined ? undefined : lookup(content.formats, brand.formatId);
  if (brand === undefined || format === undefined) return actions;
  const stores = valuesOf(state.stores)
    .filter((s) => s.companyId === company.id)
    .sort((a, b) => a.id.localeCompare(b.id));
  const open = stores.filter((s) => s.status.kind === "open");

  // 撤退（設計 5章）。撤退を先に考え、撤退する週は出店しない
  const closing = new Set<string>();
  for (const s of open) {
    const weeksOpen = s.openedAt === null ? 0 : state.week - s.openedAt;
    if (weeksOpen >= p.closing.minWeeksOpen && losingFor(s, p.closing.lossWeeks)) closing.add(s.id);
  }
  if (company.cash < 0 && closing.size === 0 && open.length > 0) {
    const sum8 = (s: Store) => s.plHistory.slice(-8).reduce((a, pl) => a + netProfit(pl), 0);
    const worst = [...open].sort((a, b) => sum8(a) - sum8(b) || a.id.localeCompare(b.id))[0];
    if (worst !== undefined) closing.add(worst.id);
  }
  for (const id of closing) actions.push({ type: "closeStore", storeId: id as Store["id"] });

  // 店長と価格（設計 2章、3章）
  let candidates = [...company.managerCandidates];
  for (const s of open) {
    if (closing.has(s.id)) continue;
    if (s.managerId === null) {
      const c = pickCandidate(candidates, p);
      if (c !== undefined) {
        candidates = candidates.filter((x) => x.id !== c.id);
        actions.push({ type: "appointManager", storeId: s.id, candidateId: c.id });
        actions.push({ type: "setDelegation", storeId: s.id, duty: "staffCount", delegated: true });
      }
    }
    const price = priceDecision(s, state.week, p, content);
    if (price !== undefined)
      actions.push({ type: "setPriceLevel", storeId: s.id, priceLevel: price });
  }

  // 出店（設計 4章）
  if (closing.size > 0) return actions;
  const active = stores.filter((s) => s.status.kind === "open" || s.status.kind === "constructing");
  if (active.length >= p.expansion.maxStores) return actions;
  if (state.week - lastOpeningWeek(stores, content) < p.expansion.minWeeksBetweenOpenings)
    return actions;
  const tier = p.initialTier;
  const listings = valuesOf(state.properties)
    .filter((x) => x.listing.kind === "available" && x.listing.expiresAt > state.week)
    .filter(
      (x) => company.cash >= openingCost(x, format, tier, content) * p.expansion.cashMultiplier,
    );
  const score = (x: Property) => {
    const affinity = lookup(format.locationAffinity, x.locationKindId) ?? 1;
    const liking =
      p.sitePreference === "traffic"
        ? x.footTraffic * affinity
        : (x.footTraffic * affinity) / x.weeklyRent;
    return liking / (1 + crowding(x, brand.formatId, state, content));
  };
  const best = [...listings].sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id))[0];
  if (best === undefined) return actions;
  const equipment: Partial<Record<EquipmentTypeId, { tier: Tier; financing: "purchase" }>> = {};
  for (const id of equipmentTypesOf(format)) equipment[id] = { tier, financing: "purchase" };
  actions.push({
    type: "openStore",
    companyId: company.id,
    propertyId: best.id,
    brandId: brand.id,
    equipment: equipment as Record<EquipmentTypeId, { tier: Tier; financing: "purchase" }>, // 業態の設備の種類をすべて入れた
    interiorTier: tier,
    exteriorTier: tier,
    seats: best.maxSeats,
  });
  return actions;
}

/** bot の会社ごとの、その週の判断（設計 1章）。乱数は使わない（同じ状態なら同じ判断）。 */
export function planBotActions(state: GameState, ctx: TickContext): readonly BotAction[] {
  const actions: BotAction[] = [];
  for (const companyId of keysOf(state.companies).sort()) {
    const company = lookup(state.companies, companyId);
    const holding = company === undefined ? undefined : lookup(state.holdings, company.holdingId);
    if (company === undefined || holding?.controller.kind !== "bot") continue;
    if (company.solvency.kind === "bankrupt") continue;
    const personality = lookup(ctx.content.bots.personalities, holding.controller.personalityId);
    if (personality === undefined) continue;
    actions.push(...planCompany(company, personality, state, ctx.content));
  }
  return actions;
}
