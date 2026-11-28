// 週の結果の画面（docs/design/presenters.md 5章、#12）。全店舗の集計で、週間売上高・週間純利益・CF。
import {
  type GameEvent,
  type GameState,
  lookup,
  type MasterData,
  netProfit,
} from "@capital-inc/domain";
import {
  companyName,
  locationNameOf,
  playerCompany,
  plOfWeek,
  storeName,
  storesOfCompany,
} from "./common";
import { percent, signedYen, weeksLeft, yenShort } from "./format";
import { TEXTS } from "./texts";

export interface Figure {
  readonly value: number;
  readonly text: string;
  readonly change: string | null;
  readonly tone: "up" | "down" | "flat";
}

export interface Notice {
  readonly kind: "own" | "rival" | "warning";
  readonly text: string;
  readonly storeId: string | null;
}

export interface WeekResultView {
  readonly week: number;
  readonly weekLabel: string;
  readonly sales: Figure;
  readonly netProfit: Figure;
  readonly cashFlow: Figure;
  readonly notices: readonly Notice[];
}

function figure(value: number, previous: number | null): Figure {
  const diff = previous === null ? null : value - previous;
  return {
    value,
    text: yenShort(value),
    change: diff === null ? null : signedYen(diff),
    tone: diff === null || diff === 0 ? "flat" : diff > 0 ? "up" : "down",
  };
}

/**
 * 計算が終わった週（state.week − 1）の結果。events は、その週の tick が返した出来事。
 * tick のあと（週が1つ進んだあと）の状態を渡す。
 */
export function presentWeekResult(
  state: GameState,
  content: MasterData,
  events: readonly GameEvent[],
): WeekResultView {
  const week = state.week - 1;
  const company = playerCompany(state);
  const stores = storesOfCompany(state, company.id);
  const sum = (w: number, f: (pl: NonNullable<ReturnType<typeof plOfWeek>>) => number) =>
    stores.reduce((total, s) => {
      const pl = plOfWeek(s, w);
      return total + (pl === undefined ? 0 : f(pl));
    }, 0);
  const cf = (w: number) => {
    const r = company.cashFlowHistory.find((x) => x.week === w);
    return r === undefined ? null : r.cashIn - r.cashOut;
  };
  const hasPrevious = week > 0;
  return {
    week,
    weekLabel: TEXTS.weekLabel(week),
    sales: figure(
      sum(week, (pl) => pl.sales),
      hasPrevious ? sum(week - 1, (pl) => pl.sales) : null,
    ),
    netProfit: figure(sum(week, netProfit), hasPrevious ? sum(week - 1, netProfit) : null),
    cashFlow: figure(cf(week) ?? 0, hasPrevious ? cf(week - 1) : null),
    notices: events.flatMap((e) => noticeOf(state, content, e, company.id)),
  };
}

function noticeOf(state: GameState, content: MasterData, e: GameEvent, playerId: string): Notice[] {
  const kindOf = (companyId: string): Notice["kind"] => (companyId === playerId ? "own" : "rival");
  const store = "storeId" in e && e.storeId !== null ? lookup(state.stores, e.storeId) : undefined;
  const name = store === undefined ? "" : storeName(state, content, store);
  switch (e.type) {
    case "storeConstructionStarted": {
      const company = lookup(state.companies, e.companyId);
      const property = store === undefined ? undefined : lookup(state.properties, store.propertyId);
      // 結果の画面は次の週の始めに見るので、開店までの週数は「開店の週 − 次の週」
      const opensIn =
        store?.status.kind === "constructing" ? store.status.completesAt - state.week : 0;
      return [
        {
          kind: kindOf(e.companyId),
          text: TEXTS.notices.constructionStarted(
            company === undefined ? "" : companyName(company),
            property === undefined ? "" : locationNameOf(property, content),
            weeksLeft(opensIn),
          ),
          storeId: e.storeId,
        },
      ];
    }
    case "storeOpened":
      return [{ kind: kindOf(e.companyId), text: TEXTS.notices.opened(name), storeId: e.storeId }];
    case "storeClosed":
      return [{ kind: kindOf(e.companyId), text: TEXTS.notices.closed(name), storeId: e.storeId }];
    case "priceLevelChanged":
      // 競合の値下げだけを知らせる（#19）
      if (store === undefined || store.companyId === playerId || e.to >= e.from) return [];
      return [
        {
          kind: "rival",
          text: TEXTS.notices.priceDown(name, percent(e.to / 100)),
          storeId: e.storeId,
        },
      ];
    case "managerAppointed": {
      if (store === undefined || store.companyId !== playerId) return [];
      const manager = lookup(state.managers, e.managerId);
      return [
        {
          kind: "own",
          text: TEXTS.notices.managerAppointed(manager?.name ?? "", name),
          storeId: e.storeId,
        },
      ];
    }
    case "leaseRenewed":
      if (store === undefined || store.companyId !== playerId) return [];
      return [
        {
          kind: "own",
          text: TEXTS.notices.leaseRenewed(name, yenShort(e.weeklyPayment)),
          storeId: e.storeId,
        },
      ];
    case "cashWentNegative":
      if (e.companyId !== playerId) return [];
      return [
        {
          kind: "warning",
          text: TEXTS.notices.cashWentNegative(weeksLeft(e.deadline - e.week)),
          storeId: null,
        },
      ];
    case "solvencyRecovered":
      if (e.companyId !== playerId) return [];
      return [{ kind: "own", text: TEXTS.notices.solvencyRecovered, storeId: null }];
    case "companyBankrupt": {
      const company = lookup(state.companies, e.companyId);
      return [
        {
          kind: e.companyId === playerId ? "warning" : "rival",
          text: TEXTS.notices.companyBankrupt(company === undefined ? "" : companyName(company)),
          storeId: null,
        },
      ];
    }
    case "renovationStarted":
    case "renovationCompleted":
    case "staffCountChanged":
    case "hourlyWageChanged":
    case "managerDismissed":
    case "managerSalaryChanged":
    case "leaseTerminatedEarly":
      return [];
  }
}
