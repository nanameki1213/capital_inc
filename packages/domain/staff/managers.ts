// 店長：候補・選任・配置・解雇・給料・育ち方（docs/design/managers.md）。
import type {
  Company,
  GameEvent,
  GameState,
  Manager,
  ManagerAbilities,
  ManagerCandidate,
  ManagerId,
  MasterData,
  Score,
  Store,
  StoreId,
  TickContext,
} from "../contracts";
import { roundToUnit, takeIdSeq } from "../shared/id";
import { type Yen, yen } from "../shared/money";
import { type Drawn, nextInt, type RngState } from "../shared/random";
import { entriesOf, keysOf, lookup, recordFrom, valuesOf } from "../shared/record";
import { addWeeks, type Week } from "../shared/week";
import { dismissalShock } from "./morale";

export type ManagerError =
  | { readonly kind: "notFound"; readonly id: string }
  | { readonly kind: "bankrupt" }
  | { readonly kind: "storeNotOpen" }
  | { readonly kind: "outOfRange"; readonly field: "weeklySalary" };

export type ManagerResult =
  | { readonly ok: true; readonly state: GameState; readonly events: readonly GameEvent[] }
  | { readonly ok: false; readonly error: ManagerError };

const fail = (error: ManagerError): ManagerResult => ({ ok: false, error });
const SALARY_UNIT = 1_000; // 画面で読みやすくするための丸め

// ---- 状態を書きかえる小さな道具 ----

function putStore(state: GameState, store: Store): GameState {
  return { ...state, stores: { ...state.stores, [store.id]: store } };
}

function putManager(state: GameState, manager: Manager): GameState {
  return { ...state, managers: { ...state.managers, [manager.id]: manager } };
}

/** 店長への Delegation を消す（店を離れたら、任せる相手がいなくなるため）。 */
function dropDelegations(state: GameState, managerId: ManagerId): GameState {
  return {
    ...state,
    delegations: recordFrom(
      entriesOf(state.delegations).filter(([, d]) => d.delegate.managerId !== managerId),
    ),
  };
}

/** 店長を、置かれている店から外す（どの店にも置かれていない状態にする）。 */
function unassign(state: GameState, managerId: ManagerId): GameState {
  const manager = lookup(state.managers, managerId);
  if (manager === undefined || manager.storeId === null) return state;
  const store = lookup(state.stores, manager.storeId);
  let next = putManager(dropDelegations(state, managerId), { ...manager, storeId: null });
  if (store !== undefined && store.managerId === managerId)
    next = putStore(next, { ...store, managerId: null });
  return next;
}

/** 店長を店に置く。店にいまの店長がいれば、その店長はどの店にも置かれていない状態にする（設計 3章）。 */
function placeAt(state: GameState, managerId: ManagerId, storeId: StoreId): GameState {
  const store = lookup(state.stores, storeId);
  if (store === undefined) return state;
  let next = state;
  if (store.managerId !== null && store.managerId !== managerId)
    next = unassign(next, store.managerId);
  next = unassign(next, managerId);
  const manager = lookup(next.managers, managerId);
  const target = lookup(next.stores, storeId);
  if (manager === undefined || target === undefined) return next;
  return putStore(putManager(next, { ...manager, storeId }), { ...target, managerId });
}

function openStoreOf(
  state: GameState,
  storeId: StoreId,
):
  | { readonly ok: true; readonly store: Store; readonly company: Company }
  | { readonly ok: false; readonly error: ManagerError } {
  const store = lookup(state.stores, storeId);
  if (store === undefined) return { ok: false, error: { kind: "notFound", id: storeId } };
  const company = lookup(state.companies, store.companyId);
  if (company === undefined) return { ok: false, error: { kind: "notFound", id: store.companyId } };
  if (company.solvency.kind === "bankrupt") return { ok: false, error: { kind: "bankrupt" } };
  if (store.status.kind !== "open") return { ok: false, error: { kind: "storeNotOpen" } };
  return { ok: true, store, company };
}

// ---- 操作（設計 3章） ----

/** 候補から店長を選び、店に置く。 */
export function appointManager(
  state: GameState,
  storeId: StoreId,
  candidateId: ManagerId,
): ManagerResult {
  const found = openStoreOf(state, storeId);
  if (!found.ok) return fail(found.error);
  const { company } = found;
  const candidate = company.managerCandidates.find((c) => c.id === candidateId);
  if (candidate === undefined) return fail({ kind: "notFound", id: candidateId });
  const manager: Manager = {
    id: candidate.id,
    companyId: company.id,
    name: candidate.name,
    abilities: candidate.abilities,
    weeklySalary: candidate.askingSalary,
    marketSalary: candidate.askingSalary,
    hiredAt: state.week,
    weeksAsManager: 0,
    storeId: null,
  };
  const withManager = putManager(
    {
      ...state,
      companies: {
        ...state.companies,
        [company.id]: {
          ...company,
          managerCandidates: company.managerCandidates.filter((c) => c.id !== candidateId),
        },
      },
    },
    manager,
  );
  return {
    ok: true,
    state: placeAt(withManager, manager.id, storeId),
    events: [{ type: "managerAppointed", week: state.week, managerId: manager.id, storeId }],
  };
}

/** 雇っている店長を、同じ会社の別の店に置く。 */
export function assignManager(
  state: GameState,
  storeId: StoreId,
  managerId: ManagerId,
): ManagerResult {
  const found = openStoreOf(state, storeId);
  if (!found.ok) return fail(found.error);
  const manager = lookup(state.managers, managerId);
  if (manager === undefined || manager.companyId !== found.company.id)
    return fail({ kind: "notFound", id: managerId });
  if (manager.storeId === storeId) return { ok: true, state, events: [] };
  return {
    ok: true,
    state: placeAt(state, managerId, storeId),
    events: [{ type: "managerAppointed", week: state.week, managerId, storeId }],
  };
}

/** 店長を解雇する。置かれていた店の士気が、働いた週数に応じて下がる（#62 の 4章）。 */
export function dismissManager(
  state: GameState,
  managerId: ManagerId,
  content: MasterData,
): ManagerResult {
  const manager = lookup(state.managers, managerId);
  if (manager === undefined) return fail({ kind: "notFound", id: managerId });
  const company = lookup(state.companies, manager.companyId);
  if (company?.solvency.kind === "bankrupt") return fail({ kind: "bankrupt" });
  const storeId = manager.storeId;
  let next = unassign(state, managerId);
  if (storeId !== null) {
    const store = lookup(next.stores, storeId);
    if (store !== undefined) {
      const rules = content.rules.morale;
      next = putStore(next, {
        ...store,
        morale: Math.max(rules.min, store.morale - dismissalShock(manager, rules)),
      });
    }
  }
  return {
    ok: true,
    state: {
      ...next,
      managers: recordFrom(entriesOf(next.managers).filter(([id]) => id !== managerId)),
    },
    events: [{ type: "managerDismissed", week: state.week, managerId, storeId }],
  };
}

/** 店長の給料を変える。幅は相場の0.8〜2.0倍（D1、D6）。 */
export function setManagerSalary(
  state: GameState,
  managerId: ManagerId,
  weeklySalary: Yen,
  content: MasterData,
): ManagerResult {
  const manager = lookup(state.managers, managerId);
  if (manager === undefined) return fail({ kind: "notFound", id: managerId });
  const company = lookup(state.companies, manager.companyId);
  if (company?.solvency.kind === "bankrupt") return fail({ kind: "bankrupt" });
  const { min, max } = content.rules.wageRangeRate;
  if (
    !Number.isInteger(weeklySalary) ||
    weeklySalary < Math.ceil(manager.marketSalary * min) ||
    weeklySalary > Math.floor(manager.marketSalary * max)
  ) {
    return fail({ kind: "outOfRange", field: "weeklySalary" });
  }
  if (manager.weeklySalary === weeklySalary) return { ok: true, state, events: [] };
  return {
    ok: true,
    state: putManager(state, { ...manager, weeklySalary }),
    events: [
      {
        type: "managerSalaryChanged",
        week: state.week,
        managerId,
        from: manager.weeklySalary,
        to: weeklySalary,
      },
    ],
  };
}

// ---- 候補（設計 2章） ----

function pick<T>(items: readonly T[], rng: RngState): Drawn<T> {
  const i = nextInt(rng, 0, items.length - 1);
  const item = items[i.value];
  if (item === undefined) throw new Error("選ぶものがない");
  return { value: item, rng: i.rng };
}

/** 候補を1人作る。能力は会社の評判で寄せる。 */
export function generateCandidate(
  input: {
    readonly id: ManagerId;
    readonly week: Week;
    readonly reputation: Score;
    readonly content: MasterData;
  },
  rng: RngState,
): Drawn<ManagerCandidate> {
  const m = input.content.managers;
  const family = pick(m.namePool.family, rng);
  const given = pick(m.namePool.given, family.rng);
  const bonus = (input.reputation - 50) * m.reputationBonusPerPoint;
  let r = given.rng;
  const ability = (): Score => {
    const drawn = nextInt(r, m.abilities.min, m.abilities.max);
    r = drawn.rng;
    return Math.min(100, Math.max(0, drawn.value + bonus));
  };
  const abilities: ManagerAbilities = {
    operations: ability(),
    coaching: ability(),
    leadership: ability(),
  };
  const average = (abilities.operations + abilities.coaching + abilities.leadership) / 3;
  const lifetime = nextInt(r, m.candidateLifetimeWeeks.min, m.candidateLifetimeWeeks.max);
  return {
    value: {
      id: input.id,
      name: `${family.value} ${given.value}`,
      abilities,
      askingSalary: yen(
        roundToUnit(m.salaryByAbility.base + m.salaryByAbility.perPoint * average, SALARY_UNIT),
      ),
      availableUntil: addWeeks(input.week, lifetime.value),
    },
    rng: lifetime.rng,
  };
}

/**
 * 週の計算の最後に呼ぶ。次の週に期限が来る候補を外し、candidateCount 人まで足す。
 * 開店している店がない会社には並べない（#17 の「店が開店した週から」）。
 */
export function refreshCandidates(state: GameState, ctx: TickContext): GameState {
  const nextWeek = addWeeks(state.week, 1);
  let current = state;
  let rng = ctx.rng;
  for (const companyId of keysOf(state.companies).sort()) {
    const company = lookup(current.companies, companyId);
    if (company === undefined) continue;
    const openStores = valuesOf(current.stores).filter(
      (s) => s.companyId === companyId && s.status.kind === "open",
    );
    if (openStores.length === 0) {
      if (company.managerCandidates.length > 0)
        current = putCompany(current, { ...company, managerCandidates: [] });
      continue;
    }
    const reputation = openStores.reduce((sum, s) => sum + s.reputation, 0) / openStores.length;
    const candidates = company.managerCandidates.filter((c) => c.availableUntil > nextWeek);
    while (candidates.length < ctx.content.managers.candidateCount) {
      const id = takeIdSeq(current, "manager");
      current = { ...current, nextIdSeq: id.nextIdSeq };
      const drawn = generateCandidate(
        { id: id.id as ManagerId, week: nextWeek, reputation, content: ctx.content }, // 通し番号から作った、新しい ID
        rng,
      );
      rng = drawn.rng;
      candidates.push(drawn.value);
    }
    current = putCompany(current, { ...company, managerCandidates: candidates });
  }
  return current;
}

function putCompany(state: GameState, company: Company): GameState {
  return { ...state, companies: { ...state.companies, [company.id]: company } };
}

// ---- 育ち方（設計 4章） ----

/** 開店している店に置かれている店長の経験を1週増やし、能力を少し伸ばす。 */
export function growManagers(state: GameState, ctx: TickContext): GameState {
  const step = ctx.content.managers.growthPerWeek;
  const grow = (v: Score) => Math.min(100, v + step);
  const managers = entriesOf(state.managers).map(([id, m]): [typeof id, Manager] => {
    const store = m.storeId === null ? undefined : lookup(state.stores, m.storeId);
    if (store?.status.kind !== "open") return [id, m];
    return [
      id,
      {
        ...m,
        weeksAsManager: m.weeksAsManager + 1,
        abilities: {
          operations: grow(m.abilities.operations),
          coaching: grow(m.abilities.coaching),
          leadership: grow(m.abilities.leadership),
        },
      },
    ];
  });
  return { ...state, managers: recordFrom(managers) };
}
