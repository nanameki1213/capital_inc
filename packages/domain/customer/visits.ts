// 客の来店と満足度（docs/design/customer-visits.md）。1ティックの2番目で呼ぶ。
import type {
  FormatDef,
  GameState,
  MasterData,
  Property,
  Score,
  Store,
  StoreWeekPl,
  SystemOutput,
  TickContext,
} from "../contracts";
import { ZERO_YEN } from "../shared/money";
import { nextJitter, type RngState } from "../shared/random";
import { entriesOf, lookup, recordFrom, valuesOf } from "../shared/record";
import type { Week } from "../shared/week";

export interface WeeklyVisits {
  /** 来たい客の数 */
  readonly demand: number;
  /** さばける数 */
  readonly capacity: number;
  /** 実際に入れた客 */
  readonly customers: number;
  readonly lostCustomers: number;
  readonly satisfaction: StoreWeekPl["satisfaction"];
}

export interface Capacity {
  readonly total: number;
  readonly seats: number;
  readonly equipment: number;
  readonly staff: number;
}

const clampScore = (v: number): Score => Math.min(100, Math.max(0, v));

function formatOf(store: Store, state: GameState, content: MasterData): FormatDef {
  const brand = lookup(state.brands, store.brandId);
  const format = brand === undefined ? undefined : lookup(content.formats, brand.formatId);
  if (format === undefined) throw new Error(`店の業態がない: ${store.brandId}`);
  return format;
}

function propertyOf(store: Store, state: GameState): Property {
  const property = lookup(state.properties, store.propertyId);
  if (property === undefined) throw new Error(`店の物件がない: ${store.propertyId}`);
  return property;
}

/** 実質の価格 ＝ 価格の水準 ÷ (1 + 内装の価格への許容)。100% で内装の許容がなければ 1。 */
export function effectivePrice(store: Store, content: MasterData): number {
  const tolerance = content.interiorTiers[store.interior.tier - 1]?.priceTolerance ?? 0;
  return store.priceLevel / 100 / (1 + tolerance);
}

function priceEffect(store: Store, content: MasterData): number {
  return effectivePrice(store, content) ** -content.customers.priceElasticity;
}

function reputationEffect(store: Store, content: MasterData): number {
  return store.reputation / content.customers.reputationReference;
}

/** 来たい客の数（乱数のぶれと競合を入れる前）（設計 3章）。 */
export function baseDemand(
  store: Store,
  property: Property,
  format: FormatDef,
  content: MasterData,
): number {
  const m = content.customers;
  const affinity = lookup(format.locationAffinity, property.locationKindId) ?? 1;
  const attraction = content.exteriorTiers[store.exterior.tier - 1]?.attraction ?? 0;
  const appeal =
    m.newcomerShare * (attraction / m.exteriorReference) +
    (1 - m.newcomerShare) * reputationEffect(store, content);
  return property.footTraffic * m.captureRate * affinity * priceEffect(store, content) * appeal;
}

/** 近くの同じ業態の店に取られたあと、自分に残る割合（0〜1）（設計 4章）。 */
export function competitionShare(store: Store, state: GameState, content: MasterData): number {
  const { radius, strength } = content.customers.competition;
  const me = propertyOf(store, state);
  const myFormat = lookup(state.brands, store.brandId)?.formatId;
  const myAttraction = priceEffect(store, content) * reputationEffect(store, content);
  let rivals = 0;
  for (const other of valuesOf(state.stores)) {
    if (other.id === store.id || other.status.kind !== "open") continue;
    if (lookup(state.brands, other.brandId)?.formatId !== myFormat) continue;
    const there = propertyOf(other, state);
    if (there.townId !== me.townId) continue;
    const distance = Math.hypot(there.position.x - me.position.x, there.position.y - me.position.y);
    const closeness = Math.max(0, 1 - distance / radius);
    rivals += closeness * priceEffect(other, content) * reputationEffect(other, content);
  }
  // 1 ÷ (1 + 強さ × Σ 近さ × 相手の魅力 ÷ 自分の魅力) を、0 で割らない形に書きなおしたもの
  const denominator = myAttraction + strength * rivals;
  return denominator > 0 ? myAttraction / denominator : 1;
}

/** さばける数（席・設備・人手の一番小さいもの）（設計 5章）。 */
export function capacityOf(
  store: Store,
  state: GameState,
  format: FormatDef,
  content: MasterData,
): Capacity {
  const m = content.customers;
  const seats = store.seats.count * content.seats.turnsPerWeekPerSeat;
  let equipment = Number.POSITIVE_INFINITY;
  for (const category of valuesOf(format.categories)) {
    const slot = lookup(store.equipment, category.equipmentTypeId);
    const def = lookup(content.equipmentTypes, category.equipmentTypeId);
    const perWeek =
      slot === undefined || def === undefined
        ? 0
        : (def.tiers[slot.tier - 1]?.capacityPerWeek ?? 0);
    equipment = Math.min(equipment, perWeek / category.perCustomer);
  }
  if (equipment === Number.POSITIVE_INFINITY) equipment = 0;
  const manager = store.managerId === null ? undefined : lookup(state.managers, store.managerId);
  const moraleFactor = m.moraleCapacity.base + m.moraleCapacity.perPoint * store.morale;
  const managerFactor = 1 + (manager?.abilities.operations ?? 0) * m.managerCapacityPerPoint;
  const staff =
    store.staff.count *
    content.rules.operatingHoursPerWeek *
    m.servePerStaffHour *
    moraleFactor *
    managerFactor;
  return { total: Math.min(seats, equipment, staff), seats, equipment, staff };
}

/** 満足度（設計 6章）。utilization はさばける数に対する入れた客の割合。 */
export function satisfactionOf(
  store: Store,
  state: GameState,
  utilization: number,
  content: MasterData,
): StoreWeekPl["satisfaction"] {
  const m = content.customers;
  const crowding = Math.max(0, utilization - m.crowding.threshold) * m.crowding.penaltyPerRate;
  const tiers = valuesOf(store.equipment).map((slot) => m.foodByTier[slot.tier - 1] ?? 0);
  const food = tiers.length === 0 ? 0 : tiers.reduce((a, b) => a + b, 0) / tiers.length;
  const manager = store.managerId === null ? undefined : lookup(state.managers, store.managerId);
  const coaching = manager?.abilities.coaching ?? m.service.coachingWithoutManager;
  const service =
    m.service.moraleWeight * store.morale + m.service.coachingWeight * coaching - crowding;
  const value = m.value.atStandard - m.value.perPriceRate * (effectivePrice(store, content) - 1);
  const comfort = (content.interiorTiers[store.interior.tier - 1]?.comfort ?? 0) - crowding / 2;
  const parts = {
    food: clampScore(food),
    service: clampScore(service),
    value: clampScore(value),
    comfort: clampScore(comfort),
  };
  return { ...parts, overall: (parts.food + parts.service + parts.value + parts.comfort) / 4 };
}

/** 1店の、その週の客数と満足度。state はその週の始めの状態（順番で結果が変わらないように）。 */
export function visitsOf(
  store: Store,
  state: GameState,
  content: MasterData,
  rng: RngState,
): { readonly value: WeeklyVisits; readonly rng: RngState } {
  const format = formatOf(store, state, content);
  const jitter = nextJitter(rng, content.rules.randomSpread);
  const demand = Math.floor(
    baseDemand(store, propertyOf(store, state), format, content) *
      competitionShare(store, state, content) *
      jitter.value,
  );
  const capacity = Math.floor(capacityOf(store, state, format, content).total);
  const customers = Math.min(demand, capacity);
  const utilization = capacity > 0 ? customers / capacity : 0;
  return {
    value: {
      demand,
      capacity,
      customers,
      lostCustomers: demand - customers,
      satisfaction: satisfactionOf(store, state, utilization, content),
    },
    rng: jitter.rng,
  };
}

/** その週の記録の書きはじめ。お金の欄は次の「売上と費用」（#52）が埋める（設計 2章）。 */
function visitWeekPl(week: Week, visits: WeeklyVisits): StoreWeekPl {
  return {
    week,
    customers: visits.customers,
    lostCustomers: visits.lostCustomers,
    satisfaction: visits.satisfaction,
    sales: ZERO_YEN,
    costOfSales: { ingredients: ZERO_YEN },
    sga: {
      staffWages: ZERO_YEN,
      managerSalary: ZERO_YEN,
      rent: ZERO_YEN,
      depreciation: ZERO_YEN,
      lease: ZERO_YEN,
      upfrontFee: ZERO_YEN,
      other: ZERO_YEN,
    },
    extraordinaryLosses: { leasePenalty: ZERO_YEN, lossOnSale: ZERO_YEN, writeOff: ZERO_YEN },
  };
}

/** 開店している店ごとに、その週の客数と満足度を出し、その週の記録を書きはじめる。 */
export function computeVisits(state: GameState, ctx: TickContext): SystemOutput {
  let rng = ctx.rng;
  const stores = entriesOf(state.stores)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, store]): [typeof id, Store] => {
      if (store.status.kind !== "open") return [id, store];
      const visits = visitsOf(store, state, ctx.content, rng);
      rng = visits.rng;
      return [
        id,
        { ...store, plHistory: [...store.plHistory, visitWeekPl(state.week, visits.value)] },
      ];
    });
  return { state: { ...state, stores: recordFrom(stores) }, events: [] };
}
