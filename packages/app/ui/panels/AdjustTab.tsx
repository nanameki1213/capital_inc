import type { StoreDetailView } from "@capital-inc/adapters";
import { useState } from "react";
import type { GameController } from "../../game/controller";
import { Stepper } from "../parts/Stepper";
import { UI } from "../texts";

interface Props {
  readonly view: StoreDetailView;
  readonly game: GameController;
  readonly onMessage: (message: string) => void;
}

function Hint({
  label,
  hint,
}: {
  readonly label: string;
  readonly hint: StoreDetailView["price"]["hintUp"];
}) {
  if (hint === null) return null;
  const arrow = (d: "up" | "down") => (d === "up" ? "↑" : "↓");
  return (
    <span className="muted">
      {label}：{UI.adjust.customers}
      <span className={hint.customers}>{arrow(hint.customers)}</span> {UI.adjust.perCustomer}
      <span className={hint.perCustomer}>{arrow(hint.perCustomer)}</span>
    </span>
  );
}

export function AdjustTab({ view, game, onMessage }: Props) {
  const [confirmClose, setConfirmClose] = useState(false);
  const send = (cmd: Parameters<GameController["send"]>[0]) => {
    const r = game.send(cmd);
    if (!r.ok) onMessage(r.message);
  };
  const open = view.status.kind === "open";
  const c = game.commands;
  const step =
    view.price.options.length > 1 ? (view.price.options[1] ?? 0) - (view.price.options[0] ?? 0) : 5;
  return (
    <div>
      <div className="card">
        <div className="row">
          <span>{view.status.text}</span>
        </div>
        <div className="row">
          <span>{UI.adjust.reputation}</span>
          <strong>{view.reputation}</strong>
        </div>
        <div className="row">
          <span>{UI.adjust.morale}</span>
          <strong>{view.morale}</strong>
        </div>
        {view.capacity === null ? null : (
          <>
            <div className="row">
              <span className="muted">{UI.adjust.capacity}</span>
              <span>
                {view.capacity.seats} / {view.capacity.equipment} / {view.capacity.staff}
              </span>
            </div>
            <div className="muted">{view.capacity.text}</div>
          </>
        )}
        {view.lastWeek === null ? null : (
          <div className="row">
            <span className="muted">{UI.adjust.lastWeek}</span>
            <span>
              {view.lastWeek.customers}人 / {view.lastWeek.sales} / {view.lastWeek.netProfit}
            </span>
          </div>
        )}
      </div>
      {!open ? null : (
        <>
          <Stepper
            label={UI.adjust.price}
            value={view.price.level}
            min={view.price.options[0] ?? 80}
            max={view.price.options.at(-1) ?? 130}
            step={step}
            display={`${String(view.price.level)}%`}
            note={view.price.delegated ? UI.adjust.delegated : null}
            onChange={(v) => {
              send(c.setPriceLevel(view.storeId, v));
            }}
          />
          <div className="row">
            <Hint label={UI.adjust.hintUp} hint={view.price.hintUp} />
            <Hint label={UI.adjust.hintDown} hint={view.price.hintDown} />
          </div>
          <Stepper
            label={UI.adjust.staff}
            value={view.staff.count}
            min={view.staff.min}
            max={view.staff.max}
            step={1}
            display={`${String(view.staff.count)}人`}
            note={view.staff.delegated ? UI.adjust.delegated : null}
            onChange={(v) => {
              send(c.setStaffCount(view.storeId, v));
            }}
          />
          <Stepper
            label={UI.adjust.wage}
            value={view.staff.hourlyWageValue}
            min={view.staff.wageMin}
            max={view.staff.wageMax}
            step={10}
            display={view.staff.hourlyWage}
            onChange={(v) => {
              send(c.setHourlyWage(view.storeId, v));
            }}
          />
          {!view.canDelegate ? null : (
            <div className="card">
              <div>{UI.adjust.delegate}</div>
              <label className="row">
                <span>{UI.adjust.staff}</span>
                <input
                  type="checkbox"
                  checked={view.staff.delegated}
                  onChange={(e) => {
                    send(c.setDelegation(view.storeId, "staffCount", e.target.checked));
                  }}
                />
              </label>
              <label className="row">
                <span>{UI.adjust.price}</span>
                <input
                  type="checkbox"
                  checked={view.price.delegated}
                  onChange={(e) => {
                    send(c.setDelegation(view.storeId, "priceLevel", e.target.checked));
                  }}
                />
              </label>
            </div>
          )}
          {confirmClose ? (
            <div className="card">
              <p>{UI.adjust.closeConfirm}</p>
              <div className="row">
                <button
                  onClick={() => {
                    setConfirmClose(false);
                  }}
                >
                  {UI.cancel}
                </button>
                <button
                  className="primary"
                  onClick={() => {
                    setConfirmClose(false);
                    send(c.closeStore(view.storeId));
                  }}
                >
                  {UI.adjust.close}
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => {
                setConfirmClose(true);
              }}
            >
              {UI.adjust.close}
            </button>
          )}
        </>
      )}
    </div>
  );
}
