// 街の区画（docs/design/town-zoning.md 3章）。区画は town.json の文字で描いた地図で決まる。
import type { LocationKindId, TownCellDef, TownDef } from "../contracts";

export interface Cell {
  readonly x: number;
  readonly y: number;
}

const EMPTY: TownCellDef = { kind: "empty" };

/** 地図のマスの種類。地図の外や、legend にない文字は「空き地」として扱う（検証は adapters で済んでいる）。 */
export function cellOf(town: TownDef, x: number, y: number): TownCellDef {
  const ch = town.layout[y]?.charAt(x) ?? "";
  return town.legend[ch] ?? EMPTY;
}

/** その立地の、物件を置けるマス（行の順、左から右）。 */
export function cellsOfKind(town: TownDef, kind: LocationKindId): readonly Cell[] {
  const cells: Cell[] = [];
  for (let y = 0; y < town.height; y++) {
    for (let x = 0; x < town.width; x++) {
      const cell = cellOf(town, x, y);
      if (cell.kind === "location" && cell.locationKindId === kind) cells.push({ x, y });
    }
  }
  return cells;
}
