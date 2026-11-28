// 地図に並ぶ物件を作り、週ごとに入れ替える（docs/design/initial-state-and-listings.md 3章、4章）。
import type {
  GameState,
  LocationKindId,
  MasterData,
  Property,
  PropertyId,
  TickContext,
  TownDef,
  TownId,
} from "../contracts";
import { roundToUnit, takeIdSeq } from "../shared/id";
import { yen } from "../shared/money";
import { type Drawn, nextFloat, nextInt, type RngState } from "../shared/random";
import { entriesOf, keysOf, recordFrom, valuesOf } from "../shared/record";
import { addWeeks, type Week } from "../shared/week";
import { type Cell, cellsOfKind } from "./town-layout";

/** 画面で読みやすくするための丸めの単位（バランスの数字ではない）。 */
const YEN_UNIT = 1_000;
const TRAFFIC_UNIT = 10;

export interface Position {
  readonly x: number;
  readonly y: number;
}

/** 重みに比例して1つ選ぶ。キーを並べてから選ぶので、データの並び順に左右されない。 */
function pickWeighted<K extends string>(
  weights: Readonly<Record<K, number>>,
  rng: RngState,
): Drawn<K> {
  const keys = keysOf(weights).sort();
  const total = keys.reduce((sum, k) => sum + weights[k], 0);
  if (!(total > 0)) throw new Error("立地の重みの合計が 0");
  const drawn = nextFloat(rng);
  let threshold = drawn.value * total;
  for (const k of keys) {
    threshold -= weights[k];
    if (threshold < 0) return { value: k, rng: drawn.rng };
  }
  // 小数の誤差で最後まで来たときは、最後のキーにする
  const last = keys[keys.length - 1];
  if (last === undefined) throw new Error("立地の重みが空");
  return { value: last, rng: drawn.rng };
}

/** その立地の区画のうち、ほかの物件がないマス（行の順）。 */
function freeCells(
  town: TownDef,
  kind: LocationKindId,
  taken: readonly Position[],
): readonly Cell[] {
  return cellsOfKind(town, kind).filter((c) => !taken.some((t) => t.x === c.x && t.y === c.y));
}

function lerp(range: { readonly min: number; readonly max: number }, q: number): number {
  return range.min + q * (range.max - range.min);
}

/** 物件を1つ作る。listing は available で、期限は listedAt + 2〜3週。 */
export function generateProperty(
  input: {
    readonly id: PropertyId;
    readonly townId: TownId;
    readonly listedAt: Week;
    readonly taken: readonly Position[];
    readonly content: MasterData;
  },
  rng: RngState,
): Drawn<Property> {
  const { town, locationKinds } = input.content;
  // 立地を重みで選ぶ。区画に空きのない立地は外して選ぶ（#79 の 3章）
  const weights = recordFrom(
    entriesOf(town.locationWeights).filter(([k]) => freeCells(town, k, input.taken).length > 0),
  );
  if (keysOf(weights).length === 0) throw new Error("どの区画にも空いているマスがない");
  const kind = pickWeighted<LocationKindId>(weights, rng);
  const def = locationKinds[kind.value];
  if (def === undefined) throw new Error(`マスターデータに立地がない: ${kind.value}`);

  // 立地の「良さ」q を1つ引き、人通り・家賃・前金をそろえて決める（好立地ほど高い）
  const quality = nextFloat(kind.rng);
  const q = quality.value;
  const seats = nextInt(quality.rng, def.maxSeats.min, def.maxSeats.max);
  const cells = freeCells(town, kind.value, input.taken);
  const cellIndex = nextInt(seats.rng, 0, cells.length - 1);
  const cell = cells[cellIndex.value];
  if (cell === undefined) throw new Error(`区画に空いているマスがない: ${kind.value}`);
  const position = { value: { x: cell.x, y: cell.y }, rng: cellIndex.rng };
  const lifetime = nextInt(
    position.rng,
    town.listingLifetimeWeeks.min,
    town.listingLifetimeWeeks.max,
  );

  return {
    value: {
      id: input.id,
      townId: input.townId,
      position: position.value,
      locationKindId: kind.value,
      maxSeats: seats.value,
      footTraffic: roundToUnit(lerp(def.footTraffic, q), TRAFFIC_UNIT),
      weeklyRent: yen(roundToUnit(lerp(def.weeklyRent, q), YEN_UNIT)),
      upfrontFee: yen(roundToUnit(lerp(def.upfrontFee, q), YEN_UNIT)),
      listing: { kind: "available", expiresAt: addWeeks(input.listedAt, lifetime.value) },
    },
    rng: lifetime.rng,
  };
}

/** 地図に並ぶ物件を、count 件になるまで足す。足した物件の listedAt は week。 */
export function fillListings(
  state: GameState,
  townId: TownId,
  week: Week,
  count: number,
  content: MasterData,
  rng: RngState,
): Drawn<GameState> {
  let current = state;
  let r = rng;
  const available = () =>
    valuesOf(current.properties).filter(
      (p) => p.townId === townId && p.listing.kind === "available",
    ).length;
  while (available() < count) {
    const id = takeIdSeq(current, "property");
    const drawn = generateProperty(
      {
        id: id.id as PropertyId, // 通し番号から作った、新しい物件の ID
        townId,
        listedAt: week,
        taken: valuesOf(current.properties).map((p) => p.position),
        content,
      },
      r,
    );
    r = drawn.rng;
    current = {
      ...current,
      nextIdSeq: id.nextIdSeq,
      properties: { ...current.properties, [drawn.value.id]: drawn.value },
    };
  }
  return { value: current, rng: r };
}

/**
 * 週 state.week の計算の最後に呼ぶ。次の週（week + 1）に期限が来ている物件を外し、
 * 地図に並ぶ数まで新しい物件を足す。店が出た物件は外さない。
 */
export function refreshListings(state: GameState, ctx: TickContext): GameState {
  const nextWeek = addWeeks(state.week, 1);
  const kept = entriesOf(state.properties).filter(
    ([, p]) => p.listing.kind === "occupied" || p.listing.expiresAt > nextWeek,
  );
  let current: GameState = { ...state, properties: recordFrom(kept) };
  let rng = ctx.rng;
  for (const townId of keysOf(state.towns).sort()) {
    const filled = fillListings(
      current,
      townId,
      nextWeek,
      ctx.content.town.listingsShown,
      ctx.content,
      rng,
    );
    current = filled.value;
    rng = filled.rng;
  }
  return current;
}
