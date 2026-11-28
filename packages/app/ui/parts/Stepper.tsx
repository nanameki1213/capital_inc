// 刻みのあるつまみと ± のボタン（docs/design/app-screens.md 8章）。動かすたびに onChange を呼ぶ。
interface Props {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly display: string;
  readonly note?: string | null;
  readonly onChange: (value: number) => void;
}

export function Stepper({ label, value, min, max, step, display, note, onChange }: Props) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  return (
    <div className="card">
      <div className="row">
        <span>{label}</span>
        <strong>{display}</strong>
      </div>
      <div className="row">
        <button
          aria-label={`${label}を下げる`}
          disabled={value <= min}
          onClick={() => {
            onChange(clamp(value - step));
          }}
        >
          −
        </button>
        <input
          aria-label={label}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => {
            onChange(clamp(Number(e.target.value)));
          }}
        />
        <button
          aria-label={`${label}を上げる`}
          disabled={value >= max}
          onClick={() => {
            onChange(clamp(value + step));
          }}
        >
          ＋
        </button>
      </div>
      {note == null ? null : <div className="muted">{note}</div>}
    </div>
  );
}
