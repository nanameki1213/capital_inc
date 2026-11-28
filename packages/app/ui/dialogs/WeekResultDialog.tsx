import type { Figure, WeekResultView } from "@capital-inc/adapters";
import { useEffect } from "react";
import { UI } from "../texts";

function FigureCard({ label, figure }: { readonly label: string; readonly figure: Figure }) {
  const arrow = figure.tone === "up" ? "↑" : figure.tone === "down" ? "↓" : "";
  return (
    <div className="figure">
      <div className="muted">{label}</div>
      <div className="value">{figure.text}</div>
      {figure.change === null ? null : (
        <div className={figure.tone === "flat" ? "muted" : figure.tone}>
          {arrow} {figure.change}
        </div>
      )}
    </div>
  );
}

/** 「次の週へ」のたびに必ず出す（#12）。Enter でも閉じられる。 */
export function WeekResultDialog({
  view,
  onClose,
  onSelectStore,
}: {
  readonly view: WeekResultView;
  readonly onClose: () => void;
  readonly onSelectStore: (storeId: string) => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  const t = UI.weekResult;
  return (
    <div className="dialog-backdrop" role="dialog" aria-label={t.title(view.weekLabel)}>
      <div className="dialog">
        <h2>{t.title(view.weekLabel)}</h2>
        <div className="figures">
          <FigureCard label={t.sales} figure={view.sales} />
          <FigureCard label={t.netProfit} figure={view.netProfit} />
          <FigureCard label={t.cashFlow} figure={view.cashFlow} />
        </div>
        {view.notices.length === 0 ? (
          <p className="muted">{t.noNotices}</p>
        ) : (
          view.notices.map((n, i) => (
            <div key={i} className="notice">
              <span className={`dot ${n.kind}`} />
              {n.storeId === null ? (
                <span>{n.text}</span>
              ) : (
                <button
                  onClick={() => {
                    if (n.storeId !== null) onSelectStore(n.storeId);
                    onClose();
                  }}
                >
                  {n.text}
                </button>
              )}
            </div>
          ))
        )}
        <div className="row">
          <span />
          <button className="primary" onClick={onClose} autoFocus>
            {UI.close}
          </button>
        </div>
      </div>
    </div>
  );
}
