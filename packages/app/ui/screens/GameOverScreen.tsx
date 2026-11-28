import type { GameOverView } from "@capital-inc/adapters";
import { UI } from "../texts";

/** 倒産したとき（#76）。数字と短い一言だけにする。 */
export function GameOverScreen({
  view,
  onBack,
}: {
  readonly view: GameOverView;
  readonly onBack: () => void;
}) {
  return (
    <div className="dialog-backdrop" role="dialog" aria-label={view.title}>
      <div className="dialog">
        <h2>{view.title}</h2>
        <p>{view.companyName}</p>
        <p>{view.summary}</p>
        <p className="muted">{view.finalCash}</p>
        <button className="primary" onClick={onBack}>
          {UI.backToTitle}
        </button>
      </div>
    </div>
  );
}
