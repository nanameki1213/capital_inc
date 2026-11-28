// ゲームを始めたときの状態（docs/design/initial-state-and-listings.md 2章）。
// domain の入口に置くので、各機能フォルダの関数を使える（機能フォルダどうしの import にはならない）。
import type {
  BotCompanyDef,
  BrandId,
  Company,
  CompanyBrand,
  CompanyId,
  GameState,
  Holding,
  HoldingId,
  MasterData,
  Property,
  Store,
  StoreId,
  TownId,
} from "./contracts";
import { takeIdSeq } from "./shared/id";
import { type Yen, yen } from "./shared/money";
import { deriveRng, nextInt, type RngState } from "./shared/random";
import { valuesOf } from "./shared/record";
import { addWeeks, week } from "./shared/week";
import {
  fillListings,
  generateProperty,
  purchasedAsset,
  purchasedEquipment,
  tierIndex,
} from "./store";

const WEEK0 = week(0);

interface Draft {
  state: GameState;
  rng: RngState;
}

/** 通し番号から、新しい ID の文字列を作る。ブランド型には、呼び出す側で変える（新しく作った ID なので）。 */
function issueId(draft: Draft, prefix: string): string {
  const taken = takeIdSeq(draft.state, prefix);
  draft.state = { ...draft.state, nextIdSeq: taken.nextIdSeq };
  return taken.id;
}

/** ホールディングス・会社・業態を1組作る（プレイヤーも bot も同じ形：contracts.md 1章の4）。 */
function addCompanyGroup(
  draft: Draft,
  input: {
    readonly name: string;
    readonly brandName: string;
    readonly formatId: CompanyBrand["formatId"];
    readonly controller: Holding["controller"];
    readonly cash: Yen;
  },
): { holdingId: HoldingId; companyId: CompanyId; brandId: BrandId } {
  const holdingId = issueId(draft, "holding") as HoldingId;
  const companyId = issueId(draft, "company") as CompanyId;
  const brandId = issueId(draft, "brand") as BrandId;
  const holding: Holding = {
    id: holdingId,
    name: input.name,
    controller: input.controller,
    companyIds: [companyId],
    facilities: {},
  };
  const company: Company = {
    id: companyId,
    holdingId,
    name: input.name,
    cash: input.cash,
    brandIds: [brandId],
    solvency: { kind: "solvent" },
    listing: { kind: "private" },
    managerCandidates: [],
    cashFlowHistory: [],
  };
  const brand: CompanyBrand = {
    id: brandId,
    companyId,
    formatId: input.formatId,
    name: input.brandName,
  };
  draft.state = {
    ...draft.state,
    holdings: { ...draft.state.holdings, [holdingId]: holding },
    companies: { ...draft.state.companies, [companyId]: company },
    brands: { ...draft.state.brands, [brandId]: brand },
  };
  return { holdingId, companyId, brandId };
}

/** bot の最初の店を、週0に開店済みの状態で置く。物件は地図に並ぶ物件とは別に作る。 */
function addBotStore(
  draft: Draft,
  def: BotCompanyDef,
  ids: { companyId: CompanyId; brandId: BrandId },
  townId: TownId,
  content: MasterData,
): void {
  const personality = content.bots.personalities[def.personalityId];
  const format = content.formats[def.formatId];
  if (personality === undefined)
    throw new Error(`マスターデータに bot の性格がない: ${def.personalityId}`);
  if (format === undefined) throw new Error(`マスターデータに業態がない: ${def.formatId}`);

  const propertyId = issueId(draft, "property") as Property["id"];
  const storeId = issueId(draft, "store") as StoreId;
  const drawn = generateProperty(
    {
      id: propertyId,
      townId,
      listedAt: WEEK0,
      taken: valuesOf(draft.state.properties).map((p) => p.position),
      content,
    },
    draft.rng,
  );
  draft.rng = drawn.rng;
  const property: Property = { ...drawn.value, listing: { kind: "occupied", storeId } };

  const tier = personality.initialTier;
  const interiorPrice = content.interiorTiers[tierIndex(tier)].price;
  const exteriorPrice = content.exteriorTiers[tierIndex(tier)].price;
  // 広さいっぱいに席を置く（#45 では決めていない。bot の詳細設計で見なおす）
  const seatsCost = yen(property.maxSeats * content.seats.pricePerSeat);

  const store: Store = {
    id: storeId,
    companyId: ids.companyId,
    brandId: ids.brandId,
    propertyId,
    status: { kind: "open" },
    openedAt: WEEK0,
    equipment: purchasedEquipment(content, format, tier, WEEK0),
    interior: { tier, assets: [purchasedAsset(interiorPrice, WEEK0)] },
    exterior: { tier, assets: [purchasedAsset(exteriorPrice, WEEK0)] },
    seats: { count: property.maxSeats, assets: [purchasedAsset(seatsCost, WEEK0)] },
    priceLevel: personality.priceLevel,
    staff: { count: format.defaultStaffCount, hourlyWage: format.marketHourlyWage },
    morale: content.rules.morale.initial,
    reputation: personality.initialReputation,
    managerId: null,
    plHistory: [],
  };
  draft.state = {
    ...draft.state,
    properties: { ...draft.state.properties, [propertyId]: property },
    stores: { ...draft.state.stores, [storeId]: store },
  };
}

export function createInitialState(seed: number, content: MasterData): GameState {
  const playerFormat = content.rules.startingFormatId;
  const draft: Draft = {
    state: {
      saveVersion: 1,
      seed,
      week: WEEK0,
      nextIdSeq: 1,
      playerHoldingId: "" as HoldingId, // すぐ下でプレイヤーのホールディングスの ID に置き換える
      holdings: {},
      companies: {},
      brands: {},
      stores: {},
      managers: {},
      delegations: {},
      towns: {},
      properties: {},
    },
    rng: deriveRng(seed, 0, "initialState"),
  };

  // 街は1つ（フェーズ1）
  const townId = issueId(draft, "town") as TownId;
  draft.state = { ...draft.state, towns: { [townId]: { id: townId, name: content.town.name } } };

  // プレイヤー：ホールディングス1つ・会社1つ・業態1つ。店はない（A6）
  const format = content.formats[playerFormat];
  if (format === undefined) throw new Error(`マスターデータに業態がない: ${playerFormat}`);
  const player = addCompanyGroup(draft, {
    name: "",
    brandName: format.name,
    formatId: playerFormat,
    controller: { kind: "player" },
    cash: content.rules.startingCash,
  });
  draft.state = { ...draft.state, playerHoldingId: player.holdingId };

  // bot の会社と、開店済みの最初の店
  for (const def of content.bots.companies) {
    const ids = addCompanyGroup(draft, {
      name: def.name,
      brandName: def.brandName,
      formatId: def.formatId,
      controller: { kind: "bot", personalityId: def.personalityId },
      cash: def.startingCash,
    });
    for (let i = 0; i < def.initialStores; i++) addBotStore(draft, def, ids, townId, content);
  }

  // 地図に並ぶ物件。初めの期限は1〜3週でばらけさせる
  const filled = fillListings(
    draft.state,
    townId,
    WEEK0,
    content.town.listingsShown,
    content,
    draft.rng,
  );
  let rng = filled.rng;
  const properties = { ...filled.value.properties };
  for (const p of valuesOf(filled.value.properties).sort((a, b) => a.id.localeCompare(b.id))) {
    if (p.listing.kind !== "available") continue;
    const expires = nextInt(rng, 1, 3);
    rng = expires.rng;
    properties[p.id] = {
      ...p,
      listing: { kind: "available", expiresAt: addWeeks(WEEK0, expires.value) },
    };
  }
  return { ...filled.value, properties };
}
