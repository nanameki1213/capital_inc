// 店舗損益計算書（docs/design/presenters.md 5章、#18、E1〜E3、C4、C5）。
import {
  type GameState,
  grossProfit,
  type MasterData,
  netProfit,
  operatingProfit,
  type PlBenchmarkDef,
  type StoreId,
  type StoreWeekPl,
  totalSga,
  yen,
  ZERO_YEN,
} from "@capital-inc/domain";
import { storeOf } from "./common";
import { people, percent, signedYen, yenExact } from "./format";
import { TEXTS } from "./texts";

export type PlPeriod = "week" | "last4" | "sinceOpening";

export interface PlRow {
  readonly label: string;
  readonly amount: string;
  readonly ratio: string;
  readonly change: string | null;
  readonly benchmark: null | { readonly text: string; readonly level: "ok" | "caution" | "alert" };
}

export interface PlSection {
  readonly label: string;
  readonly kind: "line" | "subtotal" | "total";
  readonly rows: readonly PlRow[];
}

export interface StorePlView {
  readonly title: string;
  readonly period: PlPeriod;
  readonly sections: readonly PlSection[];
  readonly kpis: {
    readonly customers: string;
    readonly averageSpend: string;
    readonly lostCustomers: string;
  };
  readonly satisfaction: readonly { readonly label: string; readonly value: number }[];
  readonly trend: readonly { readonly week: number; readonly netProfit: number }[];
}

/** 複数の週の記録を、1つの記録に足し合わせる（期間の切り替え：#18）。満足度は最後の週のもの。 */
function sumPl(pls: readonly StoreWeekPl[]): StoreWeekPl | undefined {
  const last = pls.at(-1);
  if (last === undefined) return undefined;
  const add = (f: (pl: StoreWeekPl) => number) => yen(pls.reduce((s, pl) => s + f(pl), 0));
  return {
    week: last.week,
    customers: pls.reduce((s, pl) => s + pl.customers, 0),
    lostCustomers: pls.reduce((s, pl) => s + pl.lostCustomers, 0),
    satisfaction: last.satisfaction,
    sales: add((pl) => pl.sales),
    costOfSales: { ingredients: add((pl) => pl.costOfSales.ingredients) },
    sga: {
      staffWages: add((pl) => pl.sga.staffWages),
      managerSalary: add((pl) => pl.sga.managerSalary),
      rent: add((pl) => pl.sga.rent),
      depreciation: add((pl) => pl.sga.depreciation),
      lease: add((pl) => pl.sga.lease),
      upfrontFee: add((pl) => pl.sga.upfrontFee),
      other: add((pl) => pl.sga.other),
    },
    extraordinaryLosses: {
      leasePenalty: add((pl) => pl.extraordinaryLosses.leasePenalty),
      lossOnSale: add((pl) => pl.extraordinaryLosses.lossOnSale),
      writeOff: add((pl) => pl.extraordinaryLosses.writeOff),
    },
  };
}

function benchmarkOf(amount: number, sales: number, b: PlBenchmarkDef): PlRow["benchmark"] {
  if (sales <= 0) return null;
  const r = amount / sales;
  return {
    text: TEXTS.benchmark(percent(b.target)),
    level: r <= b.target ? "ok" : r <= b.caution ? "caution" : "alert",
  };
}

export function presentStorePl(
  state: GameState,
  content: MasterData,
  storeId: StoreId,
  period: PlPeriod,
): StorePlView {
  const store = storeOf(state, storeId);
  const history = store.plHistory;
  const selected =
    period === "week" ? history.slice(-1) : period === "last4" ? history.slice(-4) : history;
  const pl = sumPl(selected);
  const previous = period === "week" ? history.at(-2) : undefined;
  const sales = pl?.sales ?? ZERO_YEN;
  const b = content.plBenchmarks;

  const row = (label: string, f: (x: StoreWeekPl) => number, bench?: PlBenchmarkDef): PlRow => {
    const amount = pl === undefined ? 0 : f(pl);
    return {
      label,
      amount: yenExact(amount),
      ratio: sales > 0 ? percent(amount / sales) : "—",
      change: previous === undefined || pl === undefined ? null : signedYen(amount - f(previous)),
      benchmark: bench === undefined ? null : benchmarkOf(amount, sales, bench),
    };
  };
  const t = TEXTS.plRows;
  const s = TEXTS.plSections;
  const sections: PlSection[] = [
    { label: s.sales, kind: "line", rows: [row(t.sales, (x) => x.sales)] },
    {
      label: s.costOfSales,
      kind: "line",
      rows: [row(t.ingredients, (x) => x.costOfSales.ingredients, b.ingredients)],
    },
    { label: s.grossProfit, kind: "subtotal", rows: [row(s.grossProfit, grossProfit)] },
    {
      label: s.sga,
      kind: "line",
      rows: [
        // 人件費の目安は、店員と店長を合わせた額で見る（#78 の 6章）
        row(t.staffWages, (x) => x.sga.staffWages, undefined),
        row(t.managerSalary, (x) => x.sga.managerSalary),
        row(t.rent, (x) => x.sga.rent, b.rent),
        row(t.depreciation, (x) => x.sga.depreciation),
        row(t.lease, (x) => x.sga.lease),
        row(t.upfrontFee, (x) => x.sga.upfrontFee),
        row(t.other, (x) => x.sga.other),
        row(s.sga, totalSga),
      ],
    },
    { label: s.operatingProfit, kind: "subtotal", rows: [row(s.operatingProfit, operatingProfit)] },
    {
      label: s.extraordinary,
      kind: "line",
      rows: [
        row(t.leasePenalty, (x) => x.extraordinaryLosses.leasePenalty),
        row(t.lossOnSale, (x) => x.extraordinaryLosses.lossOnSale),
        row(t.writeOff, (x) => x.extraordinaryLosses.writeOff),
      ],
    },
    { label: s.netProfit, kind: "total", rows: [row(s.netProfit, netProfit)] },
  ];
  // 人件費（店員）の行に、店員と店長を合わせた人件費の目安をつける
  const sga = sections[3];
  const staffRow = sga?.rows[0];
  if (sga !== undefined && staffRow !== undefined && pl !== undefined) {
    const staff = pl.sga.staffWages + pl.sga.managerSalary;
    sections[3] = {
      ...sga,
      rows: [{ ...staffRow, benchmark: benchmarkOf(staff, sales, b.staff) }, ...sga.rows.slice(1)],
    };
  }

  const customers = pl?.customers ?? 0;
  return {
    title: TEXTS.storePlTitle,
    period,
    sections,
    kpis: {
      customers: people(customers),
      averageSpend: customers > 0 ? yenExact(Math.round(sales / customers)) : "—",
      lostCustomers: people(pl?.lostCustomers ?? 0),
    },
    satisfaction:
      pl === undefined
        ? []
        : [
            { label: TEXTS.satisfaction.food, value: Math.round(pl.satisfaction.food) },
            { label: TEXTS.satisfaction.service, value: Math.round(pl.satisfaction.service) },
            { label: TEXTS.satisfaction.value, value: Math.round(pl.satisfaction.value) },
            { label: TEXTS.satisfaction.comfort, value: Math.round(pl.satisfaction.comfort) },
          ],
    trend: history.slice(-12).map((x) => ({ week: x.week, netProfit: netProfit(x) })),
  };
}
