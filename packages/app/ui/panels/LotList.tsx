import type { MapLot } from "@capital-inc/adapters";
import { UI } from "../texts";

/** 何も選んでいないときの、物件と店の一覧（地図を押さなくても同じ操作ができる：#11）。 */
export function LotList({
  lots,
  onSelect,
}: {
  readonly lots: readonly MapLot[];
  readonly onSelect: (id: string) => void;
}) {
  const order = ["ownStore", "constructing", "listing", "rivalStore", "closed"];
  const sorted = [...lots].sort(
    (a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.depth - b.depth,
  );
  return (
    <div className="lot-list">
      <h3>{UI.lots}</h3>
      {sorted.map((lot) => (
        <button
          key={lot.propertyId}
          onClick={() => {
            onSelect(lot.propertyId);
          }}
        >
          <div className="row">
            <span>{lot.label}</span>
            <span className="muted">{lot.locationName}</span>
          </div>
          {lot.badge === null ? null : <div className="muted">{lot.badge.text}</div>}
        </button>
      ))}
    </div>
  );
}
