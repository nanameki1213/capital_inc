import type { ManagersView, PlPeriod } from "@capital-inc/adapters";
import { useState } from "react";
import type { GameController } from "../../game/controller";
import { UI } from "../texts";
import { AdjustTab } from "./AdjustTab";
import { ManagerTab } from "./ManagerTab";
import { PlTab } from "./PlTab";

type Tab = "adjust" | "pl" | "manager";

interface Props {
  readonly storeId: string;
  readonly game: GameController;
  readonly managers: ManagersView;
  /** 状態が変わったら作りなおすための鍵（週と操作の回数）。 */
  readonly version: unknown;
  readonly onMessage: (message: string) => void;
}

export function StorePanel({ storeId, game, managers, onMessage }: Props) {
  const [tab, setTab] = useState<Tab>("adjust");
  const [period, setPeriod] = useState<PlPeriod>("week");
  const detail = game.storeDetail(storeId);
  const tabs: Tab[] = ["adjust", "pl", "manager"];
  return (
    <div>
      <h3>{detail.name}</h3>
      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={t === tab}
            onClick={() => {
              setTab(t);
            }}
          >
            {UI.tabs[t]}
          </button>
        ))}
      </div>
      {tab === "adjust" ? <AdjustTab view={detail} game={game} onMessage={onMessage} /> : null}
      {tab === "pl" ? (
        <PlTab view={game.storePl(storeId, period)} period={period} onPeriod={setPeriod} />
      ) : null}
      {tab === "manager" ? (
        <ManagerTab view={detail} managers={managers} game={game} onMessage={onMessage} />
      ) : null}
    </div>
  );
}
