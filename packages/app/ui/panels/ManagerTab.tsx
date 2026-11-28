import type { ManagersView, StoreDetailView } from "@capital-inc/adapters";
import { useState } from "react";
import type { GameController } from "../../game/controller";
import { Stepper } from "../parts/Stepper";
import { UI } from "../texts";

interface Props {
  readonly view: StoreDetailView;
  readonly managers: ManagersView;
  readonly game: GameController;
  readonly onMessage: (message: string) => void;
}

export function ManagerTab({ view, managers, game, onMessage }: Props) {
  const [confirmDismiss, setConfirmDismiss] = useState(false);
  const send = (cmd: Parameters<GameController["send"]>[0]) => {
    const r = game.send(cmd);
    if (!r.ok) onMessage(r.message);
  };
  const c = game.commands;
  const m = view.manager;
  const employed = m === null ? undefined : managers.employed.find((e) => e.id === m.id);
  const idle = managers.employed.filter((e) => e.storeName === null);
  const open = view.status.kind === "open";
  return (
    <div>
      <h3>{UI.manager.current}</h3>
      {m === null ? (
        <p className="muted">{UI.manager.none}</p>
      ) : (
        <div className="card">
          <div className="row">
            <strong>{m.name}</strong>
            <span className="muted">{UI.manager.weeksAsManager(m.weeksAsManager)}</span>
          </div>
          {m.abilities.map((a) => (
            <div key={a.label} className="row">
              <span>{a.label}</span>
              <meter min={0} max={100} value={a.value} />
              <span>{a.value}</span>
            </div>
          ))}
          {employed === undefined ? null : (
            <Stepper
              label={UI.manager.salary}
              value={employed.weeklySalaryValue}
              min={employed.salaryMin}
              max={employed.salaryMax}
              step={1_000}
              display={employed.weeklySalary}
              onChange={(v) => {
                send(c.setManagerSalary(m.id, v));
              }}
            />
          )}
          {confirmDismiss ? (
            <div>
              <p>{UI.manager.dismissConfirm}</p>
              <div className="row">
                <button
                  onClick={() => {
                    setConfirmDismiss(false);
                  }}
                >
                  {UI.cancel}
                </button>
                <button
                  className="primary"
                  onClick={() => {
                    setConfirmDismiss(false);
                    send(c.dismissManager(m.id));
                  }}
                >
                  {UI.manager.dismiss}
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => {
                setConfirmDismiss(true);
              }}
            >
              {UI.manager.dismiss}
            </button>
          )}
        </div>
      )}
      {!open ? null : (
        <>
          {idle.length === 0 ? null : (
            <>
              <h3>{UI.manager.idle}</h3>
              {idle.map((e) => (
                <div key={e.id} className="card">
                  <div className="row">
                    <strong>{e.name}</strong>
                    <span>{e.weeklySalary}</span>
                  </div>
                  <button
                    onClick={() => {
                      send(c.assignManager(view.storeId, e.id));
                    }}
                  >
                    {UI.manager.assign}
                  </button>
                </div>
              ))}
            </>
          )}
          <h3>{UI.manager.candidates}</h3>
          {managers.candidates.map((cand) => (
            <div key={cand.id} className="card">
              <div className="row">
                <strong>{cand.name}</strong>
                <span>{cand.askingSalary}</span>
              </div>
              {cand.abilities.map((a) => (
                <div key={a.label} className="row">
                  <span className="muted">{a.label}</span>
                  <span>{a.value}</span>
                </div>
              ))}
              <div className="row">
                <span className="muted">{UI.manager.weeksLeft(cand.expiresInWeeks)}</span>
                <button
                  onClick={() => {
                    send(c.appointManager(view.storeId, cand.id));
                  }}
                >
                  {UI.manager.appoint}
                </button>
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
