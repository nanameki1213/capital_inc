// どの画面でも上に出る帯（docs/design/presenters.md 5章）。
import { type GameState } from "@capital-inc/domain";
import { companyName, playerCompany, storesOfCompany } from "./common";
import { weeksLeft, yenShort } from "./format";
import { TEXTS } from "./texts";

export interface HeaderView {
  readonly week: number;
  readonly weekLabel: string;
  readonly companyName: string;
  readonly cash: string;
  readonly storeCount: number;
  readonly warning:
    | null
    | { readonly kind: "grace"; readonly weeksLeft: number; readonly text: string }
    | { readonly kind: "bankrupt"; readonly text: string };
}

export function presentHeader(state: GameState): HeaderView {
  const company = playerCompany(state);
  const open = storesOfCompany(state, company.id).filter(
    (s) =>
      s.status.kind === "open" ||
      s.status.kind === "constructing" ||
      s.status.kind === "renovating",
  );
  const s = company.solvency;
  const warning =
    s.kind === "grace"
      ? {
          kind: "grace" as const,
          weeksLeft: s.deadline - state.week,
          text: TEXTS.warning.grace(weeksLeft(s.deadline - state.week)),
        }
      : s.kind === "bankrupt"
        ? { kind: "bankrupt" as const, text: TEXTS.warning.bankrupt }
        : null;
  return {
    week: state.week,
    weekLabel: TEXTS.weekLabel(state.week),
    companyName: companyName(company),
    cash: yenShort(company.cash),
    storeCount: open.length,
    warning,
  };
}
