// 任せる切り替えの操作（docs/design/delegation.md 2章）。任された店長の判断は store/delegates.ts。
import type {
  DelegatedDuty,
  Delegation,
  DelegationId,
  GameEvent,
  GameState,
  StoreId,
} from "../contracts";
import { takeIdSeq } from "../shared/id";
import { entriesOf, lookup, recordFrom, valuesOf } from "../shared/record";

export type DelegationError =
  | { readonly kind: "notFound"; readonly id: string }
  | { readonly kind: "storeNotOpen" }
  | { readonly kind: "noManager" };

export type DelegationResult =
  | { readonly ok: true; readonly state: GameState; readonly events: readonly GameEvent[] }
  | { readonly ok: false; readonly error: DelegationError };

/** 項目の並びをそろえる（同じ状態なら同じデータになるように）。 */
const DUTY_ORDER: readonly DelegatedDuty[] = ["staffCount", "priceLevel"];

/** 店の1つの項目を、任せる / 任せない に切り替える。出来事は出さない（設計 2章）。 */
export function setDelegation(
  state: GameState,
  storeId: StoreId,
  duty: DelegatedDuty,
  delegated: boolean,
): DelegationResult {
  const store = lookup(state.stores, storeId);
  if (store === undefined) return { ok: false, error: { kind: "notFound", id: storeId } };
  if (store.status.kind !== "open") return { ok: false, error: { kind: "storeNotOpen" } };
  const managerId = store.managerId;
  if (managerId === null) return { ok: false, error: { kind: "noManager" } };

  const current = valuesOf(state.delegations).find(
    (d) => d.scope.storeId === storeId && d.delegate.managerId === managerId,
  );
  const duties = DUTY_ORDER.filter((d) =>
    d === duty ? delegated : (current?.duties.includes(d) ?? false),
  );

  const others = entriesOf(state.delegations).filter(([id]) => id !== current?.id);
  if (duties.length === 0)
    return { ok: true, state: { ...state, delegations: recordFrom(others) }, events: [] };

  let next = state;
  let id = current?.id;
  if (id === undefined) {
    const taken = takeIdSeq(state, "delegation");
    id = taken.id as DelegationId; // 通し番号から作った、新しい ID
    next = { ...next, nextIdSeq: taken.nextIdSeq };
  }
  const delegation: Delegation = {
    id,
    delegate: { kind: "manager", managerId },
    scope: { kind: "store", storeId },
    duties,
    policy: { kind: "standard" },
  };
  return {
    ok: true,
    state: { ...next, delegations: recordFrom([...others, [id, delegation]]) },
    events: [],
  };
}
