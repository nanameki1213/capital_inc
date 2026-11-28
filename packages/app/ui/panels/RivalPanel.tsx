import type { MapLot } from "@capital-inc/adapters";
import { UI } from "../texts";

export function RivalPanel({ lot }: { readonly lot: MapLot }) {
  return (
    <div>
      <h3>{lot.label}</h3>
      <div className="card">
        <div className="row">
          <span>{UI.rival.company}</span>
          <strong>{lot.rival?.companyName ?? ""}</strong>
        </div>
        <div className="row">
          <span>{UI.rival.price}</span>
          <strong>{lot.rival?.priceLevel ?? ""}</strong>
        </div>
        <div className="row">
          <span>{UI.rival.busy}</span>
          <strong>{lot.busy === null ? "—" : UI.busy[lot.busy]}</strong>
        </div>
      </div>
    </div>
  );
}
