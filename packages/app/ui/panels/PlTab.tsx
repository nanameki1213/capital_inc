import { type PlPeriod, type StorePlView, TEXTS } from "@capital-inc/adapters";
import { UI } from "../texts";

function Trend({ points }: { readonly points: StorePlView["trend"] }) {
  if (points.length < 2) return null;
  const w = 300;
  const h = 60;
  const values = points.map((p) => p.netProfit);
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const x = (i: number) => (i / (points.length - 1)) * w;
  const y = (v: number) => h - ((v - min) / span) * h;
  const d = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.netProfit).toFixed(1)}`)
    .join(" ");
  return (
    <svg width={w} height={h} role="img" aria-label={UI.pl.trend}>
      <line x1={0} x2={w} y1={y(0)} y2={y(0)} stroke="#e6ded2" />
      <path d={d} fill="none" stroke="#2bb3a3" strokeWidth={2} />
    </svg>
  );
}

export function PlTab({
  view,
  period,
  onPeriod,
}: {
  readonly view: StorePlView;
  readonly period: PlPeriod;
  readonly onPeriod: (p: PlPeriod) => void;
}) {
  const periods: PlPeriod[] = ["week", "last4", "sinceOpening"];
  return (
    <div>
      <h3>{view.title}</h3>
      <div className="tabs" role="tablist">
        {periods.map((p) => (
          <button
            key={p}
            role="tab"
            aria-selected={p === period}
            onClick={() => {
              onPeriod(p);
            }}
          >
            {UI.pl[p]}
          </button>
        ))}
      </div>
      <table className="pl">
        <tbody>
          {view.sections.flatMap((s) =>
            s.rows.map((r) => (
              <tr key={`${s.label}-${r.label}`} className={s.kind}>
                <td>{r.label}</td>
                <td className="num">{r.amount}</td>
                <td className="num">{r.ratio}</td>
                <td className="num">
                  {r.benchmark === null ? null : (
                    <span className={`bench-${r.benchmark.level}`}>{r.benchmark.text}</span>
                  )}
                </td>
                <td className="num muted">{r.change ?? ""}</td>
              </tr>
            )),
          )}
        </tbody>
      </table>
      <div className="card">
        <div className="row">
          <span>{TEXTS.kpis.customers}</span>
          <strong>{view.kpis.customers}</strong>
        </div>
        <div className="row">
          <span>{TEXTS.kpis.averageSpend}</span>
          <strong>{view.kpis.averageSpend}</strong>
        </div>
        <div className="row">
          <span>{TEXTS.kpis.lostCustomers}</span>
          <strong>{view.kpis.lostCustomers}</strong>
        </div>
      </div>
      <div className="card">
        {view.satisfaction.map((s) => (
          <div key={s.label} className="row">
            <span>{s.label}</span>
            <meter min={0} max={100} value={s.value} />
            <span>{s.value}</span>
          </div>
        ))}
      </div>
      <div className="muted">{UI.pl.trend}</div>
      <Trend points={view.trend} />
    </div>
  );
}
