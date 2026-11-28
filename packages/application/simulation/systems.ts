import {
  customerVisitSystem,
  financeSystem,
  reputationSystem,
  staffSystem,
  storeOperationSystem,
  type System,
} from "@capital-inc/domain";

export interface NamedSystem {
  /** 乱数の用途の名前にも使う。変えると、その system の乱数の並びが変わる。 */
  readonly name: string;
  readonly run: System;
}

/**
 * 1ティックで呼ぶ systems の順番。順番はこの1か所だけで決める（architecture 5.2、2026-11-17 判断、#12）。
 * 変えるときは issue で提案する。
 * 1番目の「競合 bot の行動」は system ではなく、tick の最初の runBots で行う（bot の操作を
 * プレイヤーと同じ Command で通すため：#74）。ここには2番目以降を並べる。
 */
export const TICK_SYSTEMS: readonly NamedSystem[] = [
  { name: "customerVisit", run: customerVisitSystem }, // 2. 客の来店
  { name: "storeOperation", run: storeOperationSystem }, // 3. 売上と費用
  { name: "staff", run: staffSystem }, // 4. 店員と店長（士気、店長の成長）
  { name: "reputation", run: reputationSystem }, // 5. 評判
  { name: "finance", run: financeSystem }, // 6. お金
];
