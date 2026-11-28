// 街の地図（docs/design/presenters.md 5章）。アイソメトリックな3Dで描くための、格子の上の位置と、
// 描く順番、見た目のヒントだけを返す。3Dの描き方（投影、カメラ、モデル）は画面（app）で決める。
import {
  cellOf,
  type CompanyId,
  equipmentTypesOf,
  type GameState,
  keysOf,
  lookup,
  type MasterData,
  openingCost,
  type Property,
  type Store,
  type Tier,
  valuesOf,
} from "@capital-inc/domain";
import { companyName, locationNameOf, playerCompany, storeName } from "./common";
import { people, percent, weeksLeft, yenShort } from "./format";
import { TEXTS } from "./texts";

export interface MapLot {
  readonly propertyId: string;
  readonly storeId: string | null;
  readonly x: number;
  readonly y: number;
  /** 奥から手前に描く順番の鍵（x ＋ y）。 */
  readonly depth: number;
  readonly locationKind: string;
  readonly locationName: string;
  readonly kind: "listing" | "ownStore" | "rivalStore" | "constructing" | "closed";
  readonly building: null | {
    readonly size: "small" | "medium" | "large";
    readonly style: Tier;
    readonly colorKey: string;
  };
  readonly label: string;
  readonly badge: null | { readonly text: string; readonly tone: "info" | "warning" };
  readonly busy: "quiet" | "normal" | "busy" | null;
  readonly listing: null | {
    readonly weeklyRent: string;
    readonly upfrontFee: string;
    readonly footTraffic: string;
    readonly maxSeats: number;
    readonly expiresInWeeks: number;
    readonly standardOpeningCost: string;
  };
  readonly rival: null | { readonly priceLevel: string; readonly companyName: string };
}

/** 地面の1マス（#79）。画面は種類ごとに色や小物を変える。 */
export interface MapTile {
  readonly x: number;
  readonly y: number;
  readonly ground: string; // 立地の ID（station など）、または "road"・"empty"・"landmark"
}

/** 駅などの目印の建物（#79）。 */
export interface MapLandmark {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** 描く順番の鍵（いちばん手前のマスの x ＋ y）。 */
  readonly depth: number;
}

export interface MapView {
  readonly width: number;
  readonly height: number;
  readonly tiles: readonly MapTile[];
  readonly landmarks: readonly MapLandmark[];
  readonly lots: readonly MapLot[];
}

/** すべてのマスの地面（行の順）と、目印の建物の位置と大きさ。 */
function groundOf(content: MasterData): { tiles: MapTile[]; landmarks: MapLandmark[] } {
  const { town } = content;
  const tiles: MapTile[] = [];
  const extents = new Map<string, { minX: number; minY: number; maxX: number; maxY: number }>();
  for (let y = 0; y < town.height; y++) {
    for (let x = 0; x < town.width; x++) {
      const cell = cellOf(town, x, y);
      tiles.push({ x, y, ground: cell.kind === "location" ? cell.locationKindId : cell.kind });
      if (cell.kind === "landmark") {
        const e = extents.get(cell.landmarkId);
        extents.set(
          cell.landmarkId,
          e === undefined
            ? { minX: x, minY: y, maxX: x, maxY: y }
            : {
                minX: Math.min(e.minX, x),
                minY: Math.min(e.minY, y),
                maxX: Math.max(e.maxX, x),
                maxY: Math.max(e.maxY, y),
              },
        );
      }
    }
  }
  const landmarks = [...extents.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, e]) => ({
      id,
      name: town.landmarks[id]?.name ?? id,
      x: e.minX,
      y: e.minY,
      width: e.maxX - e.minX + 1,
      height: e.maxY - e.minY + 1,
      depth: e.maxX + e.maxY,
    }));
  return { tiles, landmarks };
}

function sizeOf(maxSeats: number): "small" | "medium" | "large" {
  return maxSeats <= 24 ? "small" : maxSeats <= 36 ? "medium" : "large";
}

/** 直近の週の混み具合。入れなかった客が客の5%を超えたら混んでいる、席の4割に満たなければ空いている。 */
function busyOf(store: Store, content: MasterData): MapLot["busy"] {
  const pl = store.plHistory.at(-1);
  if (store.status.kind !== "open" || pl === undefined) return null;
  if (pl.lostCustomers > pl.customers * 0.05) return "busy";
  if (pl.customers < store.seats.count * content.seats.turnsPerWeekPerSeat * 0.4) return "quiet";
  return "normal";
}

/** 会社ごとの色の鍵。プレイヤーは "player"、bot は会社の ID の順に "rival1" から。 */
function colorKeys(state: GameState): ReadonlyMap<CompanyId, string> {
  const player = playerCompany(state).id;
  const map = new Map<CompanyId, string>([[player, "player"]]);
  keysOf(state.companies)
    .filter((id) => id !== player)
    .sort()
    .forEach((id, i) => map.set(id, `rival${String(i + 1)}`));
  return map;
}

function standardCost(state: GameState, content: MasterData, property: Property): string {
  const company = playerCompany(state);
  const brandId = company.brandIds[0];
  const brand = brandId === undefined ? undefined : lookup(state.brands, brandId);
  const format = brand === undefined ? undefined : lookup(content.formats, brand.formatId);
  if (brand === undefined || format === undefined) return "";
  const tier: Tier = 2;
  const equipment = Object.fromEntries(
    equipmentTypesOf(format).map((id) => [id, { tier, financing: "purchase" as const }]),
  ) as Parameters<typeof openingCost>[0]["equipment"]; // 業態の設備の種類をすべて入れた
  const cost = openingCost(
    {
      companyId: company.id,
      propertyId: property.id,
      brandId: brand.id,
      equipment,
      interiorTier: tier,
      exteriorTier: tier,
      seats: property.maxSeats,
    },
    property,
    content,
  );
  return yenShort(cost.total);
}

export function presentMap(state: GameState, content: MasterData): MapView {
  const player = playerCompany(state).id;
  const colors = colorKeys(state);
  const lots = valuesOf(state.properties).map((property): MapLot => {
    const base = {
      propertyId: property.id,
      x: property.position.x,
      y: property.position.y,
      depth: property.position.x + property.position.y,
      locationKind: property.locationKindId,
      locationName: locationNameOf(property, content),
    };
    if (property.listing.kind === "available") {
      const expires = property.listing.expiresAt - state.week;
      return {
        ...base,
        storeId: null,
        kind: "listing",
        building: null,
        label: TEXTS.vacantLot,
        badge: expires <= 1 ? { text: TEXTS.badges.expiring, tone: "warning" } : null,
        busy: null,
        listing: {
          weeklyRent: yenShort(property.weeklyRent),
          upfrontFee: yenShort(property.upfrontFee),
          footTraffic: people(property.footTraffic),
          maxSeats: property.maxSeats,
          expiresInWeeks: expires,
          standardOpeningCost: standardCost(state, content, property),
        },
        rival: null,
      };
    }
    const store = lookup(state.stores, property.listing.storeId);
    if (store === undefined) throw new Error(`店がない: ${property.listing.storeId}`);
    const own = store.companyId === player;
    const company = lookup(state.companies, store.companyId);
    const busy = busyOf(store, content);
    const kind: MapLot["kind"] =
      store.status.kind === "constructing"
        ? "constructing"
        : store.status.kind === "closed"
          ? "closed"
          : own
            ? "ownStore"
            : "rivalStore";
    const badge: MapLot["badge"] =
      store.status.kind === "constructing"
        ? {
            text: TEXTS.badges.constructing(weeksLeft(store.status.completesAt - state.week)),
            tone: "info",
          }
        : busy === "busy"
          ? { text: TEXTS.badges.full, tone: "info" }
          : null;
    return {
      ...base,
      storeId: store.id,
      kind,
      building: {
        size: sizeOf(property.maxSeats),
        style: store.exterior.tier,
        colorKey: colors.get(store.companyId) ?? "rival0",
      },
      label: storeName(state, content, store),
      badge,
      busy,
      listing: null,
      rival:
        own || company === undefined
          ? null
          : { priceLevel: percent(store.priceLevel / 100), companyName: companyName(company) },
    };
  });
  lots.sort((a, b) => a.depth - b.depth || a.x - b.x || a.propertyId.localeCompare(b.propertyId));
  const { tiles, landmarks } = groundOf(content);
  return { width: content.town.width, height: content.town.height, tiles, landmarks, lots };
}
