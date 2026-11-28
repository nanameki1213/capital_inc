// 倒産したときの画面（docs/design/presenters.md 5章、#76）。数字と短い一言だけにする。
import { type GameState } from "@capital-inc/domain";
import { companyName, playerCompany, storesOfCompany } from "./common";
import { yenShort } from "./format";
import { TEXTS } from "./texts";

export interface GameOverView {
  readonly title: string;
  readonly companyName: string;
  readonly bankruptWeek: number;
  readonly finalCash: string;
  readonly summary: string;
}

/** プレイヤーの会社が倒産していなければ null。 */
export function presentGameOver(state: GameState): GameOverView | null {
  const company = playerCompany(state);
  if (company.solvency.kind !== "bankrupt") return null;
  const stores = storesOfCompany(state, company.id).length;
  return {
    title: TEXTS.gameOver.title,
    companyName: companyName(company),
    bankruptWeek: company.solvency.at,
    finalCash: yenShort(company.cash),
    summary: TEXTS.gameOver.summary(company.solvency.at + 1, stores),
  };
}
