// 地図の表示用データ（MapView）から、3D で並べるものを組み立てる（docs/design/app-screens.md 7章）。
// 描き方に依存しない計算だけをここに置き、テストできるようにする。
import type { MapLot, MapView } from "@capital-inc/adapters";
import {
  CLOSED_COLOR,
  COMPANY_COLORS,
  FALLBACK_COMPANY_COLOR,
  GROUND_COLORS,
  WALL_COLOR,
} from "./palette";

/** 1マスの3Dの位置（マスの真ん中）。地図の x が3Dの x、y が3Dの z。 */
export function worldOf(x: number, y: number): readonly [number, number] {
  return [x + 0.5, y + 0.5];
}

export const BUILDING_SIZE = {
  small: { width: 0.62, height: 0.55 },
  medium: { width: 0.74, height: 0.8 },
  large: { width: 0.86, height: 1.1 },
} as const;

export const PEOPLE_BY_BUSY = { quiet: 0, normal: 2, busy: 5 } as const;

export interface SceneTile {
  readonly key: string;
  readonly x: number;
  readonly z: number;
  readonly color: string;
}

export interface SceneLot {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly kind: MapLot["kind"];
  readonly width: number;
  readonly height: number;
  readonly wall: string;
  readonly roof: string;
  /** 外装の段階で足す飾り：2で日よけ、3で看板、4で屋上の植木。 */
  readonly awning: boolean;
  readonly sign: boolean;
  readonly rooftopGarden: boolean;
  readonly people: number;
  readonly label: string;
  readonly badge: MapLot["badge"];
}

export interface SceneLandmark {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
}

export interface Scene {
  readonly center: readonly [number, number];
  readonly size: readonly [number, number];
  readonly tiles: readonly SceneTile[];
  readonly lots: readonly SceneLot[];
  readonly landmarks: readonly SceneLandmark[];
}

export function buildScene(view: MapView): Scene {
  return {
    center: [view.width / 2, view.height / 2],
    size: [view.width, view.height],
    tiles: view.tiles.map((t) => {
      const [x, z] = worldOf(t.x, t.y);
      return {
        key: `${String(t.x)},${String(t.y)}`,
        x,
        z,
        color: GROUND_COLORS[t.ground] ?? GROUND_COLORS.empty ?? "#a8d690",
      };
    }),
    lots: view.lots.map((lot): SceneLot => {
      const [x, z] = worldOf(lot.x, lot.y);
      const size = lot.building === null ? BUILDING_SIZE.small : BUILDING_SIZE[lot.building.size];
      const company =
        lot.building === null
          ? FALLBACK_COMPANY_COLOR
          : (COMPANY_COLORS[lot.building.colorKey] ?? FALLBACK_COMPANY_COLOR);
      const style = lot.building?.style ?? 1;
      const closed = lot.kind === "closed";
      return {
        id: lot.propertyId,
        x,
        z,
        kind: lot.kind,
        width: size.width,
        height: size.height,
        wall: closed ? CLOSED_COLOR : WALL_COLOR,
        roof: closed ? CLOSED_COLOR : company,
        awning: !closed && style >= 2,
        sign: !closed && style >= 3,
        rooftopGarden: !closed && style >= 4,
        people: lot.busy === null ? 0 : PEOPLE_BY_BUSY[lot.busy],
        label: lot.label,
        badge: lot.badge,
      };
    }),
    landmarks: view.landmarks.map((l) => ({
      id: l.id,
      name: l.name,
      x: l.x + l.width / 2,
      z: l.y + l.height / 2,
      width: l.width,
      depth: l.height,
    })),
  };
}
