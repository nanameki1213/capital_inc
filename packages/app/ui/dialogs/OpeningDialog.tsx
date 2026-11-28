import type { OpeningPlanInput, TierOption } from "@capital-inc/adapters";
import { type ReactNode, useState } from "react";
import type { GameController } from "../../game/controller";
import { EquipmentArt, InteriorArt } from "../illustrations";
import { UI } from "../texts";

type Tier = 1 | 2 | 3 | 4;
type Financing = "purchase" | "lease";

interface Props {
  readonly game: GameController;
  readonly propertyId: string;
  readonly player: { readonly companyId: string; readonly brandId: string };
  readonly onClose: () => void;
  readonly onMessage: (message: string) => void;
}

/** 段階の選択肢。art があれば、選択肢ごとに小さな絵を付け、選んでいる段階を大きな絵でも見せる。 */
function TierPicker({
  label,
  options,
  value,
  onChange,
  art,
}: {
  readonly label: string;
  readonly options: readonly TierOption[];
  readonly value: Tier;
  readonly onChange: (t: Tier) => void;
  readonly art?: (tier: Tier, name: string, size: number) => ReactNode;
}) {
  const selected = options.find((o) => o.tier === value);
  return (
    <div className="card">
      <div>{label}</div>
      <div className={art === undefined ? "tabs" : "tier-picker"}>
        {art === undefined || selected === undefined ? null : (
          <div className="tier-preview">
            {art(selected.tier, `${label}：${selected.name}`, 180)}
          </div>
        )}
        <div
          className={art === undefined ? "tabs" : "tier-options"}
          role="radiogroup"
          aria-label={label}
        >
          {options.map((o) => (
            <button
              key={o.tier}
              role="radio"
              aria-checked={o.tier === value}
              aria-selected={o.tier === value}
              className={art === undefined ? undefined : "tier-option"}
              onClick={() => {
                onChange(o.tier);
              }}
            >
              {art === undefined ? null : art(o.tier, o.name, 72)}
              <span>
                {o.name}（{o.price}）
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="muted">{selected?.effect}</div>
    </div>
  );
}

export function OpeningDialog({ game, propertyId, player, onClose, onMessage }: Props) {
  const plan = game.openingPlan(propertyId);
  // 前に出店したときの段階を、最初から選んでおく。初めての出店は、すべて標準で買う
  const last = game.lastOpeningChoice();
  const [equipment, setEquipment] = useState<Record<string, { tier: Tier; financing: Financing }>>(
    () =>
      Object.fromEntries(
        plan.equipment.map((e) => [
          e.typeId,
          last?.equipment[e.typeId] ?? { tier: 2, financing: "purchase" },
        ]),
      ),
  );
  const [interior, setInterior] = useState<Tier>(last?.interiorTier ?? 2);
  const [exterior, setExterior] = useState<Tier>(last?.exteriorTier ?? 2);
  const [seats, setSeats] = useState(Math.min(24, plan.seats.max));
  const input: OpeningPlanInput = {
    companyId: player.companyId,
    propertyId,
    brandId: player.brandId,
    equipment,
    interiorTier: interior,
    exteriorTier: exterior,
    seats,
  };
  const cost = game.openingCost(input);
  const t = UI.opening;
  return (
    <div className="dialog-backdrop" role="dialog" aria-label={t.title}>
      <div className="dialog">
        <h2>
          {t.title}：{plan.property.label}（{plan.property.locationName}）
        </h2>
        {plan.equipment.map((e) => (
          <div key={e.typeId}>
            <TierPicker
              label={`${t.equipment}：${e.name}`}
              options={e.tiers}
              art={(tier, name, size) => (
                <EquipmentArt typeId={e.typeId} tier={tier} label={name} size={size} />
              )}
              value={equipment[e.typeId]?.tier ?? 2}
              onChange={(tier) => {
                setEquipment({
                  ...equipment,
                  [e.typeId]: { tier, financing: equipment[e.typeId]?.financing ?? "purchase" },
                });
              }}
            />
            <div className="tabs" role="radiogroup" aria-label={`${e.name}の買い方`}>
              {(["purchase", "lease"] as const).map((f) => (
                <button
                  key={f}
                  role="radio"
                  aria-checked={equipment[e.typeId]?.financing === f}
                  aria-selected={equipment[e.typeId]?.financing === f}
                  onClick={() => {
                    setEquipment({
                      ...equipment,
                      [e.typeId]: { tier: equipment[e.typeId]?.tier ?? 2, financing: f },
                    });
                  }}
                >
                  {f === "purchase" ? t.purchase : t.lease}
                </button>
              ))}
            </div>
          </div>
        ))}
        <TierPicker
          label={t.interior}
          options={plan.interior}
          art={(tier, name, size) => <InteriorArt tier={tier} label={name} size={size} />}
          value={interior}
          onChange={setInterior}
        />
        <TierPicker
          label={t.exterior}
          options={plan.exterior}
          value={exterior}
          onChange={setExterior}
        />
        <div className="card">
          <div className="row">
            <span>{t.seats}</span>
            <strong>
              {seats} / {plan.seats.max}
            </strong>
          </div>
          <input
            aria-label={t.seats}
            type="range"
            min={1}
            max={plan.seats.max}
            value={seats}
            onChange={(e) => {
              setSeats(Number(e.target.value));
            }}
          />
          <div className="muted">1席 {plan.seats.pricePerSeat}</div>
        </div>
        <div className="card">
          <div className="row">
            <span>{t.upfrontFee}</span>
            <strong>{cost.upfrontFee}</strong>
          </div>
          <div className="row">
            <span>{t.construction}</span>
            <strong>{cost.construction}</strong>
          </div>
          <div className="row">
            <span>{t.total}</span>
            <strong>{cost.total}</strong>
          </div>
          <div className="row">
            <span>{t.weeklyLease}</span>
            <span>{cost.weeklyLease}</span>
          </div>
          <div className="row">
            <span>{t.cash}</span>
            <span>{plan.cash}</span>
          </div>
          {cost.shortfall === null ? null : (
            <div className="down" role="alert">
              {cost.shortfall}
            </div>
          )}
        </div>
        <div className="row">
          <button onClick={onClose}>{UI.cancel}</button>
          <button
            className="primary"
            disabled={!cost.affordable}
            onClick={() => {
              const r = game.send(game.commands.openStore(input));
              if (r.ok) onClose();
              else onMessage(r.message);
            }}
          >
            {UI.open}
          </button>
        </div>
      </div>
    </div>
  );
}
