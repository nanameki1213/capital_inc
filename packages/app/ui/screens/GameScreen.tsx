// ゲーム画面（docs/design/app-screens.md 6章）。上に帯、真ん中に地図、右に操作の欄と「次の週へ」。
import { lazy, Suspense, useCallback, useState } from "react";
import type { GameController } from "../../game/controller";
import { useGame } from "../../game/useGame";
import { OpeningDialog } from "../dialogs/OpeningDialog";
import { WeekResultDialog } from "../dialogs/WeekResultDialog";
import { ListingPanel } from "../panels/ListingPanel";
import { LotList } from "../panels/LotList";
import { RivalPanel } from "../panels/RivalPanel";
import { StorePanel } from "../panels/StorePanel";
import { Header } from "../parts/Header";
import { Toast } from "../parts/Toast";
import { UI } from "../texts";
import { GameOverScreen } from "./GameOverScreen";

// 3D の地図は大きいので、あとから読み込む（タイトルの表示を速くするため）
const MapCanvas = lazy(() => import("../map/MapCanvas").then((m) => ({ default: m.MapCanvas })));

export function GameScreen({
  game,
  onQuit,
}: {
  readonly game: GameController;
  readonly onQuit: () => void;
}) {
  const snapshot = useGame(game);
  const [selected, setSelected] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const clearMessage = useCallback(() => {
    setMessage(null);
  }, []);
  const closeWeekResult = useCallback(() => {
    game.closeWeekResult();
  }, [game]);

  const lot =
    selected === null ? undefined : snapshot.map.lots.find((l) => l.propertyId === selected);
  const selectStore = (storeId: string) => {
    const found = snapshot.map.lots.find((l) => l.storeId === storeId);
    if (found !== undefined) setSelected(found.propertyId);
  };

  return (
    <div className="game">
      <Header view={snapshot.header} />
      <section className="map" aria-label="街の地図">
        <Suspense fallback={null}>
          <MapCanvas view={snapshot.map} selectedId={selected} onSelect={setSelected} />
        </Suspense>
      </section>
      <aside className="side">
        <div className="content">
          {lot === undefined ? <LotList lots={snapshot.map.lots} onSelect={setSelected} /> : null}
          {lot?.kind === "listing" ? (
            <ListingPanel
              lot={lot}
              onOpen={() => {
                setOpening(lot.propertyId);
              }}
            />
          ) : null}
          {lot?.kind === "rivalStore" ? <RivalPanel lot={lot} /> : null}
          {(lot?.kind === "ownStore" || lot?.kind === "constructing" || lot?.kind === "closed") &&
          lot.storeId !== null ? (
            snapshot.map.lots.some((l) => l.storeId === lot.storeId && l.kind !== "rivalStore") ? (
              <StorePanel
                storeId={lot.storeId}
                game={game}
                managers={snapshot.managers}
                version={snapshot}
                onMessage={setMessage}
              />
            ) : (
              <RivalPanel lot={lot} />
            )
          ) : null}
          {lot === undefined ? null : (
            <button
              onClick={() => {
                setSelected(null);
              }}
            >
              {UI.close}
            </button>
          )}
        </div>
        <div className="footer">
          <button
            className="primary next-week"
            disabled={snapshot.gameOver !== null || snapshot.weekResult !== null}
            onClick={() => {
              game.nextWeek();
            }}
          >
            {UI.nextWeek}
          </button>
        </div>
      </aside>
      {opening === null ? null : (
        <OpeningDialog
          game={game}
          propertyId={opening}
          player={snapshot.player}
          onClose={() => {
            setOpening(null);
            setSelected(null);
          }}
          onMessage={setMessage}
        />
      )}
      {snapshot.weekResult === null ? null : (
        <WeekResultDialog
          view={snapshot.weekResult}
          onClose={closeWeekResult}
          onSelectStore={selectStore}
        />
      )}
      {snapshot.gameOver === null || snapshot.weekResult !== null ? null : (
        <GameOverScreen view={snapshot.gameOver} onBack={onQuit} />
      )}
      <Toast message={message} onDone={clearMessage} />
    </div>
  );
}
