import type { MapLot } from "@capital-inc/adapters";
import { UI } from "../texts";

export function ListingPanel({
  lot,
  onOpen,
}: {
  readonly lot: MapLot;
  readonly onOpen: () => void;
}) {
  const l = lot.listing;
  if (l === null) return null;
  const t = UI.listing;
  return (
    <div>
      <h3>
        {lot.label}（{lot.locationName}）
      </h3>
      <div className="card">
        <div className="row">
          <span>{t.traffic}</span>
          <strong>{l.footTraffic}</strong>
        </div>
        <div className="row">
          <span>{t.rent}</span>
          <strong>{l.weeklyRent}</strong>
        </div>
        <div className="row">
          <span>{t.fee}</span>
          <strong>{l.upfrontFee}</strong>
        </div>
        <div className="row">
          <span>{t.seats}</span>
          <strong>{l.maxSeats}</strong>
        </div>
        <div className="row">
          <span>{t.expires}</span>
          <strong>{UI.manager.weeksLeft(l.expiresInWeeks)}</strong>
        </div>
        <div className="row">
          <span>{t.standardCost}</span>
          <strong>{l.standardOpeningCost}</strong>
        </div>
      </div>
      <button className="primary" onClick={onOpen}>
        {UI.open}
      </button>
    </div>
  );
}
