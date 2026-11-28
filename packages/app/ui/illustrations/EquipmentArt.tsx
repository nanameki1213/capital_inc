// 設備の絵（2026-11-28 オーナー指示：選ぶときに絵で見せる）。外の画像ファイルは使わず、SVG で描く。
// 上の段階ほど、大きく、つくりが立派になる。見た目だけで、ゲームの数字には関係しない。
import type { ReactNode } from "react";

type Tier = 1 | 2 | 3 | 4;

const INK = "#4a443d";
const METAL = "#c9ccd1";
const METAL_DARK = "#8d9298";
const ACCENT = ["#9aa3ad", "#2bb3a3", "#c0392b", "#b8860b"] as const; // 段階ごとの差し色

function Frame({
  label,
  size,
  children,
}: {
  readonly label: string;
  readonly size: number;
  readonly children: ReactNode;
}) {
  return (
    <svg role="img" aria-label={label} width={size} height={(size * 3) / 4} viewBox="0 0 120 90">
      <rect x="0" y="0" width="120" height="90" rx="10" fill="#f7f1e6" />
      <rect x="0" y="72" width="120" height="18" fill="#e2d6c2" />
      {children}
    </svg>
  );
}

function Cup({ x, y }: { readonly x: number; readonly y: number }) {
  return (
    <g>
      <path
        d={`M${String(x)} ${String(y)} h8 l-1 8 h-6 z`}
        fill="#fff"
        stroke={INK}
        strokeWidth="0.8"
      />
      <path
        d={`M${String(x + 8)} ${String(y + 2)} q3 1 0 4`}
        fill="none"
        stroke={INK}
        strokeWidth="0.8"
      />
    </g>
  );
}

/** コーヒーの機械：最低限はドリップの機械、標準は1口のエスプレッソ、上等は2口、最上級は3口とグラインダー。 */
function CoffeeMachine({ tier }: { readonly tier: Tier }) {
  const accent = ACCENT[tier - 1];
  if (tier === 1) {
    return (
      <g>
        <rect x="42" y="24" width="36" height="48" rx="4" fill="#5b5f66" />
        <rect x="46" y="28" width="28" height="10" rx="2" fill="#7b8088" />
        <rect
          x="48"
          y="50"
          width="24"
          height="20"
          rx="3"
          fill="#cfe6f0"
          stroke={INK}
          strokeWidth="0.8"
        />
        <rect x="50" y="58" width="20" height="10" fill="#6b3e22" />
        <circle cx="72" cy="33" r="1.8" fill={accent} />
      </g>
    );
  }
  const heads = tier - 1; // 1口、2口、3口
  const width = 34 + heads * 18;
  const x0 = 60 - width / 2 - (tier === 4 ? 10 : 0);
  return (
    <g>
      {/* 本体 */}
      <rect
        x={x0}
        y="22"
        width={width}
        height="50"
        rx="5"
        fill={METAL}
        stroke={METAL_DARK}
        strokeWidth="1"
      />
      <rect x={x0} y="22" width={width} height="10" rx="5" fill={accent} />
      {/* 上のカップ置き */}
      {tier >= 3 ? [0, 1, 2].map((i) => <Cup key={i} x={x0 + 6 + i * 12} y={12} />) : null}
      {/* 抽出口 */}
      {Array.from({ length: heads }, (_, i) => {
        const cx = x0 + (width / (heads + 1)) * (i + 1);
        return (
          <g key={i}>
            <rect x={cx - 6} y="40" width="12" height="6" rx="2" fill={METAL_DARK} />
            <rect x={cx - 2} y="46" width="4" height="5" fill={INK} />
            <Cup x={cx - 4} y={58} />
          </g>
        );
      })}
      {/* スチームの管 */}
      <path
        d={`M${String(x0 + width - 4)} 38 v18 q0 4 -4 4`}
        fill="none"
        stroke={METAL_DARK}
        strokeWidth="2"
      />
      {/* 最上級：グラインダー */}
      {tier === 4 ? (
        <g>
          <rect x={x0 + width + 4} y="38" width="14" height="34" rx="3" fill="#3d3a36" />
          <path
            d={`M${String(x0 + width + 2)} 38 l9 -18 l9 18 z`}
            fill="#d9c9a8"
            stroke={INK}
            strokeWidth="0.8"
          />
          <rect x={x0 + width + 7} y="56" width="8" height="6" fill={accent} />
        </g>
      ) : null}
    </g>
  );
}

/** オーブン：最低限はトースター、標準は窓つきのオーブン、上等は2段、最上級は石窯。 */
function Oven({ tier }: { readonly tier: Tier }) {
  const accent = ACCENT[tier - 1];
  if (tier === 4) {
    return (
      <g>
        <path
          d="M24 72 v-22 a36 30 0 0 1 72 0 v22 z"
          fill="#c98b6b"
          stroke="#8a5a40"
          strokeWidth="1.5"
        />
        {[0, 1, 2, 3, 4].map((i) => (
          <line
            key={i}
            x1={30 + i * 15}
            y1="44"
            x2={30 + i * 15}
            y2="72"
            stroke="#a96f52"
            strokeWidth="0.8"
          />
        ))}
        <path d="M44 72 v-12 a16 14 0 0 1 32 0 v12 z" fill="#3a2a22" />
        <path d="M52 70 q4 -10 8 -2 q4 -10 8 2 z" fill="#f39a4b" />
        <path d="M56 70 q4 -6 8 0 z" fill="#ffd36b" />
        <rect x="56" y="12" width="8" height="12" fill="#8a5a40" />
        <circle cx="96" cy="66" r="3" fill={accent} />
      </g>
    );
  }
  const decks = tier === 3 ? 2 : 1;
  const w = tier === 1 ? 44 : 64;
  const h = tier === 1 ? 28 : decks === 2 ? 50 : 36;
  const x0 = 60 - w / 2;
  const y0 = 72 - h;
  return (
    <g>
      <rect
        x={x0}
        y={y0}
        width={w}
        height={h}
        rx="4"
        fill={tier === 1 ? "#e8e1d6" : METAL}
        stroke={METAL_DARK}
        strokeWidth="1"
      />
      {Array.from({ length: decks }, (_, i) => {
        const dh = (h - 6) / decks;
        const y = y0 + 3 + i * dh;
        return (
          <g key={i}>
            <rect x={x0 + 4} y={y + 2} width={w - 18} height={dh - 4} rx="2" fill="#3a3530" />
            <rect x={x0 + 7} y={y + dh / 2} width={w - 24} height="3" fill="#f0a35e" />
            <rect x={x0 + 4} y={y} width={w - 18} height="2" fill={METAL_DARK} />
          </g>
        );
      })}
      {/* つまみ */}
      {Array.from({ length: tier === 1 ? 2 : 3 }, (_, i) => (
        <circle key={i} cx={x0 + w - 7} cy={y0 + 8 + i * 9} r="2.6" fill={i === 0 ? accent : INK} />
      ))}
      {tier >= 2 ? (
        <rect x={x0 - 2} y={y0 - 3} width={w + 4} height="4" rx="2" fill={accent} />
      ) : null}
    </g>
  );
}

/** 設備の絵。知らない種類の設備は、箱の形で描く。 */
export function EquipmentArt({
  typeId,
  tier,
  label,
  size = 120,
}: {
  readonly typeId: string;
  readonly tier: Tier;
  readonly label: string;
  readonly size?: number;
}) {
  return (
    <Frame label={label} size={size}>
      {typeId === "coffeeMachine" ? (
        <CoffeeMachine tier={tier} />
      ) : typeId === "oven" ? (
        <Oven tier={tier} />
      ) : (
        <rect
          x={40 - tier * 4}
          y={72 - 20 - tier * 8}
          width={40 + tier * 8}
          height={20 + tier * 8}
          rx="4"
          fill={ACCENT[tier - 1]}
        />
      )}
    </Frame>
  );
}
