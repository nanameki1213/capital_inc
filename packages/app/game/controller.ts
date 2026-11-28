// ゲームの進行（docs/design/app-screens.md 3章）。GameState はここだけに持ち、画面には表示用データだけを渡す。
import {
  commands,
  type GameOverView,
  type HeaderView,
  ids,
  type ManagersView,
  type MapView,
  type OpeningCostView,
  type OpeningPlanInput,
  type OpeningPlanView,
  type PlPeriod,
  presentCommandError,
  presentGameOver,
  presentHeader,
  presentManagers,
  presentMap,
  presentOpeningCost,
  presentOpeningPlan,
  presentStoreDetail,
  presentStorePl,
  presentWeekResult,
  type StoreDetailView,
  type StorePlView,
  toOpeningPlan,
  type WeekResultView,
} from "@capital-inc/adapters";
import {
  applyCommand,
  type Command,
  type ContentSource,
  newGame,
  type Result,
  tick,
} from "@capital-inc/application";

// app は domain を import しないので、状態とマスターデータの型は application の型から読む
type GameState = Result["state"];
type MasterData = ReturnType<ContentSource["load"]>;

export interface GameSnapshot {
  readonly header: HeaderView;
  readonly map: MapView;
  readonly managers: ManagersView;
  readonly gameOver: GameOverView | null;
  readonly weekResult: WeekResultView | null;
  /** 出店の画面で使う、プレイヤーの会社と業態の ID。 */
  readonly player: { readonly companyId: string; readonly brandId: string };
}

export type SendResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

export interface GameController {
  // useSyncExternalStore にそのまま渡すので、this を使わない関数の欄として書く
  readonly getSnapshot: () => GameSnapshot;
  readonly subscribe: (listener: () => void) => () => void;
  send(command: Command): SendResult;
  nextWeek(): void;
  closeWeekResult(): void;
  storeDetail(storeId: string): StoreDetailView;
  storePl(storeId: string, period: PlPeriod): StorePlView;
  openingPlan(propertyId: string): OpeningPlanView;
  openingCost(plan: OpeningPlanInput): OpeningCostView;
  readonly commands: typeof commands;
}

export function createGame(content: MasterData, seed: number): GameController {
  let state: GameState = newGame(seed, content);
  let weekResult: WeekResultView | null = null;
  let snapshot = build();
  const listeners = new Set<() => void>();

  function build(): GameSnapshot {
    const holding = state.holdings[state.playerHoldingId];
    const companyId = holding?.companyIds[0] ?? "";
    const company = state.companies[ids.company(companyId)];
    return {
      header: presentHeader(state),
      map: presentMap(state, content),
      managers: presentManagers(state, content),
      gameOver: presentGameOver(state),
      weekResult,
      player: { companyId, brandId: company?.brandIds[0] ?? "" },
    };
  }

  function changed(): void {
    snapshot = build();
    for (const l of listeners) l();
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    send(command) {
      const result = applyCommand(state, command, { content });
      if (!result.ok) return { ok: false, message: presentCommandError(result.error) };
      state = result.state;
      changed();
      return { ok: true };
    },
    nextWeek() {
      const result = tick(state, { content });
      state = result.state;
      weekResult = presentWeekResult(state, content, result.events);
      changed();
    },
    closeWeekResult() {
      weekResult = null;
      changed();
    },
    storeDetail: (storeId) => presentStoreDetail(state, content, ids.store(storeId)),
    storePl: (storeId, period) => presentStorePl(state, content, ids.store(storeId), period),
    openingPlan: (propertyId) => presentOpeningPlan(state, content, ids.property(propertyId)),
    openingCost: (plan) => presentOpeningCost(state, content, toOpeningPlan(plan)),
    commands,
  };
}
