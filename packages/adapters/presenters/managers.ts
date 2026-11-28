// 店長の候補と、雇っている店長（docs/design/presenters.md 5章、#63）。
import { type GameState, lookup, type MasterData, valuesOf } from "@capital-inc/domain";
import { playerCompany, storeName } from "./common";
import { yenShort } from "./format";
import { TEXTS } from "./texts";

type Abilities = readonly { readonly label: string; readonly value: number }[];

export interface ManagersView {
  readonly candidates: readonly {
    readonly id: string;
    readonly name: string;
    readonly abilities: Abilities;
    readonly askingSalary: string;
    readonly expiresInWeeks: number;
  }[];
  readonly employed: readonly {
    readonly id: string;
    readonly name: string;
    readonly storeName: string | null;
    readonly weeklySalary: string;
    readonly weeklySalaryValue: number;
    readonly salaryMin: number;
    readonly salaryMax: number;
    readonly weeksAsManager: number;
  }[];
}

function abilitiesOf(a: { operations: number; coaching: number; leadership: number }): Abilities {
  return [
    { label: TEXTS.abilities.operations, value: Math.round(a.operations) },
    { label: TEXTS.abilities.coaching, value: Math.round(a.coaching) },
    { label: TEXTS.abilities.leadership, value: Math.round(a.leadership) },
  ];
}

export function presentManagers(state: GameState, content: MasterData): ManagersView {
  const company = playerCompany(state);
  const { min, max } = content.rules.wageRangeRate;
  return {
    candidates: company.managerCandidates.map((c) => ({
      id: c.id,
      name: c.name,
      abilities: abilitiesOf(c.abilities),
      askingSalary: yenShort(c.askingSalary),
      expiresInWeeks: c.availableUntil - state.week,
    })),
    employed: valuesOf(state.managers)
      .filter((m) => m.companyId === company.id)
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((m) => {
        const store = m.storeId === null ? undefined : lookup(state.stores, m.storeId);
        return {
          id: m.id,
          name: m.name,
          storeName: store === undefined ? null : storeName(state, content, store),
          weeklySalary: yenShort(m.weeklySalary),
          weeklySalaryValue: m.weeklySalary,
          salaryMin: Math.ceil(m.marketSalary * min),
          salaryMax: Math.floor(m.marketSalary * max),
          weeksAsManager: m.weeksAsManager,
        };
      }),
  };
}
