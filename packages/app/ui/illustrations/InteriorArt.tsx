// 内装の絵（2026-11-28 オーナー指示：選ぶときに絵で見せる）。SVG で、店の中のようすを描く。
// 上の段階ほど、居心地のよい部屋になる。見た目だけで、ゲームの数字には関係しない。
type Tier = 1 | 2 | 3 | 4;

const WALL = ["#e4e2de", "#f3e6cf", "#f6dcc4", "#c97a5a"] as const;
const FLOOR = ["#bdbab4", "#c9a27a", "#b07a4f", "#7a4b2e"] as const;

function Chair({ x, color }: { readonly x: number; readonly color: string }) {
  return (
    <g>
      <rect x={x} y="56" width="10" height="3" fill={color} />
      <rect x={x} y="44" width="2.5" height="15" fill={color} />
      <rect x={x + 1} y="59" width="1.5" height="9" fill={color} />
      <rect x={x + 8} y="59" width="1.5" height="9" fill={color} />
    </g>
  );
}

function Plant({
  x,
  y,
  scale = 1,
}: {
  readonly x: number;
  readonly y: number;
  readonly scale?: number;
}) {
  return (
    <g transform={`translate(${String(x)} ${String(y)}) scale(${String(scale)})`}>
      <path d="M-5 0 h10 l-2 9 h-6 z" fill="#c98b6b" />
      <circle cx="-3" cy="-4" r="5" fill="#6fbf6a" />
      <circle cx="3" cy="-6" r="5" fill="#5aa95a" />
      <circle cx="0" cy="-11" r="4.5" fill="#7fcf7a" />
    </g>
  );
}

export function InteriorArt({
  tier,
  label,
  size = 120,
}: {
  readonly tier: Tier;
  readonly label: string;
  readonly size?: number;
}) {
  const i = tier - 1;
  return (
    <svg role="img" aria-label={label} width={size} height={(size * 3) / 4} viewBox="0 0 120 90">
      <rect x="0" y="0" width="120" height="90" rx="10" fill={WALL[i]} />
      {/* 最上級：れんがの壁 */}
      {tier === 4
        ? Array.from({ length: 6 }, (_, r) =>
            Array.from({ length: 8 }, (_, c) => (
              <rect
                key={`${String(r)}-${String(c)}`}
                x={c * 16 - (r % 2) * 8}
                y={r * 11}
                width="15"
                height="10"
                fill="#b8684a"
              />
            )),
          )
        : null}
      {/* 床 */}
      <rect x="0" y="68" width="120" height="22" fill={FLOOR[i]} />
      {tier >= 2
        ? Array.from({ length: 6 }, (_, k) => (
            <line key={k} x1={k * 22} y1="68" x2={k * 22 - 8} y2="90" stroke="#00000022" />
          ))
        : null}
      {/* 窓 */}
      <rect
        x="10"
        y="12"
        width={tier >= 3 ? 34 : 24}
        height="26"
        rx="2"
        fill="#cfe9f6"
        stroke="#ffffff"
        strokeWidth="2"
      />
      {/* 壁の飾り */}
      {tier >= 2 ? (
        <rect
          x="80"
          y="14"
          width="18"
          height="14"
          rx="1"
          fill="#ffffff"
          stroke="#8a6a4a"
          strokeWidth="1.5"
        />
      ) : null}
      {tier >= 2 ? <circle cx="89" cy="21" r="4" fill="#f39a4b" /> : null}
      {/* 照明 */}
      {tier === 1 ? <rect x="54" y="0" width="12" height="3" fill="#ffffff" /> : null}
      {tier >= 3
        ? [40, 76].map((x) => (
            <g key={x}>
              <line x1={x} y1="0" x2={x} y2="18" stroke="#4a443d" />
              <path
                d={`M${String(x - 6)} 24 l6 -7 l6 7 z`}
                fill={tier === 4 ? "#d4a73b" : "#f3c96b"}
              />
              <circle cx={x} cy="26" r="2.5" fill="#fff6c8" />
            </g>
          ))
        : null}
      {/* ソファ（上等から） */}
      {tier >= 3 ? (
        <g>
          <rect
            x="84"
            y="50"
            width="32"
            height="18"
            rx="4"
            fill={tier === 4 ? "#2f6f5e" : "#e8a08a"}
          />
          <rect
            x="84"
            y="44"
            width="32"
            height="10"
            rx="4"
            fill={tier === 4 ? "#3a8471" : "#f0b29e"}
          />
        </g>
      ) : null}
      {/* テーブルと椅子 */}
      <rect x="44" y="50" width="28" height="4" rx="1" fill={tier === 1 ? "#9a948b" : "#8a5a3a"} />
      <rect x="57" y="54" width="3" height="14" fill={tier === 1 ? "#9a948b" : "#6e4529"} />
      {tier === 1 ? (
        <rect x="32" y="58" width="9" height="10" fill="#9a948b" />
      ) : (
        <>
          <Chair x={30} color="#6e4529" />
          <g transform="translate(160 0) scale(-1 1)">
            <Chair x={74} color="#6e4529" />
          </g>
        </>
      )}
      {/* 植木 */}
      {tier >= 3 ? <Plant x={14} y={60} scale={tier === 4 ? 1.3 : 1} /> : null}
      {tier === 4 ? <Plant x={104} y={30} scale={0.7} /> : null}
      {/* 最上級：本棚 */}
      {tier === 4 ? (
        <g>
          <rect x="50" y="8" width="22" height="30" fill="#6e4529" />
          {[0, 1, 2].map((r) => (
            <g key={r}>
              <rect x="52" y={11 + r * 9} width="18" height="7" fill="#4a2f1c" />
              {[0, 1, 2, 3].map((b) => (
                <rect
                  key={b}
                  x={53 + b * 4}
                  y={12 + r * 9}
                  width="3"
                  height="6"
                  fill={["#c0392b", "#2bb3a3", "#e8c547", "#a07ad6"][b]}
                />
              ))}
            </g>
          ))}
        </g>
      ) : null}
    </svg>
  );
}
