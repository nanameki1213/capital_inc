// マスターデータの検証（docs/design/content-and-validation.md 2〜4章）。
// ファイルごとに検証し、そのあとファイルをまたいで参照を調べる。問題はすべて集めてから、まとめてエラーにする。
import type { MasterData } from "@capital-inc/domain";
import type { z } from "zod";
import {
  botsSchema,
  customersSchema,
  delegateSchema,
  equipmentSchema,
  fixturesSchema,
  formatSchema,
  locationsSchema,
  managersSchema,
  plBenchmarksSchema,
  rulesSchema,
  townSchema,
  traitTagsSchema,
} from "./schema";

/** ファイルを1つにまとめた生のデータ（検証の前）。 */
export interface RawContent {
  readonly rules: unknown;
  readonly locations: unknown;
  /** ファイル名（拡張子なし）→ 中身。ファイル名が業態の ID になる。 */
  readonly formats: Readonly<Record<string, unknown>>;
  readonly equipment: unknown;
  readonly fixtures: unknown;
  readonly town: unknown;
  readonly managers: unknown;
  readonly bots: unknown;
  readonly customers: unknown;
  readonly delegate: unknown;
  readonly traitTags: unknown;
  readonly plBenchmarks: unknown;
}

export interface ContentIssue {
  readonly file: string;
  readonly path: string;
  readonly message: string;
}

export class ContentValidationError extends Error {
  readonly issues: readonly ContentIssue[];
  constructor(issues: readonly ContentIssue[]) {
    super(
      `マスターデータに ${String(issues.length)} 件の問題があります:\n` +
        issues.map((i) => `- ${i.file} ${i.path}: ${i.message}`).join("\n"),
    );
    this.name = "ContentValidationError";
    this.issues = issues;
  }
}

export function parseContent(raw: RawContent): MasterData {
  const issues: ContentIssue[] = [];
  function check<S extends z.ZodType>(
    file: string,
    schema: S,
    value: unknown,
  ): z.output<S> | undefined {
    const result = schema.safeParse(value);
    if (result.success) return result.data;
    for (const issue of result.error.issues) {
      issues.push({ file, path: issue.path.map(String).join("."), message: issue.message });
    }
    return undefined;
  }

  const rules = check("rules.json", rulesSchema, raw.rules);
  const locationKinds = check("locations.json", locationsSchema, raw.locations);
  const formats: Record<string, z.output<typeof formatSchema>> = {};
  for (const [file, value] of Object.entries(raw.formats).sort(([a], [b]) => a.localeCompare(b))) {
    const parsed = check(`formats/${file}.json`, formatSchema, value);
    if (parsed !== undefined) formats[file] = parsed;
  }
  const equipmentTypes = check("equipment.json", equipmentSchema, raw.equipment);
  const fixtures = check("fixtures.json", fixturesSchema, raw.fixtures);
  const town = check("town.json", townSchema, raw.town);
  const managers = check("managers.json", managersSchema, raw.managers);
  const bots = check("bots.json", botsSchema, raw.bots);
  const customers = check("customers.json", customersSchema, raw.customers);
  const delegate = check("delegate.json", delegateSchema, raw.delegate);
  const traitTags = check("trait-tags.json", traitTagsSchema, raw.traitTags);
  const plBenchmarks = check("pl-benchmarks.json", plBenchmarksSchema, raw.plBenchmarks);

  if (
    rules === undefined ||
    locationKinds === undefined ||
    equipmentTypes === undefined ||
    fixtures === undefined ||
    town === undefined ||
    managers === undefined ||
    bots === undefined ||
    customers === undefined ||
    delegate === undefined ||
    traitTags === undefined ||
    plBenchmarks === undefined
  ) {
    throw new ContentValidationError(issues);
  }

  // ---- ファイルをまたいで調べる（設計 4章） ----
  const add = (file: string, path: string, message: string) => issues.push({ file, path, message });
  const has = (r: object, key: string) => Object.hasOwn(r, key);
  const locationIds = Object.keys(locationKinds).sort();

  if (!has(formats, rules.startingFormatId)) {
    add("rules.json", "startingFormatId", `業態「${rules.startingFormatId}」がありません`);
  }
  for (const [formatId, format] of Object.entries(formats)) {
    const file = `formats/${formatId}.json`;
    for (const [categoryId, category] of Object.entries(format.categories)) {
      if (!has(equipmentTypes, category.equipmentTypeId)) {
        add(
          file,
          `categories.${categoryId}.equipmentTypeId`,
          `設備「${category.equipmentTypeId}」がありません`,
        );
      }
      if (!Object.values(format.menu).some((item) => item.categoryId === categoryId)) {
        add(file, `categories.${categoryId}`, "この区分のメニューがありません");
      }
    }
    for (const [itemId, item] of Object.entries(format.menu)) {
      if (!has(format.categories, item.categoryId)) {
        add(file, `menu.${itemId}.categoryId`, `区分「${item.categoryId}」がありません`);
      }
    }
    const affinityIds = Object.keys(format.locationAffinity).sort();
    if (affinityIds.join(",") !== locationIds.join(",")) {
      add(
        file,
        "locationAffinity",
        `立地（${locationIds.join("、")}）とちょうど同じキーにしてください`,
      );
    }
    for (const [key, tags] of Object.entries(format.traits)) {
      tags.forEach((tag, i) => {
        const ok = key === "locations" ? has(locationKinds, tag) : has(traitTags, tag);
        if (!ok) add(file, `traits.${key}.${String(i)}`, `「${tag}」がありません`);
      });
    }
  }
  for (const [typeId, equipment] of Object.entries(equipmentTypes)) {
    equipment.cookingMethods.forEach((tag, i) => {
      if (!has(traitTags, tag))
        add("equipment.json", `${typeId}.cookingMethods.${String(i)}`, `「${tag}」がありません`);
    });
  }
  // 街の区画（#79）
  if (town.layout.length !== town.height) {
    add(
      "town.json",
      "layout",
      `${String(town.height)} 行にしてください（いまは ${String(town.layout.length)} 行）`,
    );
  }
  const cellCounts = new Map<string, number>();
  town.layout.forEach((row, y) => {
    // 区画の地図は1文字が1マスの ASCII なので、length と charAt で読む
    if (row.length !== town.width) {
      add(
        "town.json",
        `layout.${String(y)}`,
        `${String(town.width)} 文字にしてください（いまは ${String(row.length)} 文字）`,
      );
    }
    for (let x = 0; x < row.length; x++) {
      const ch = row.charAt(x);
      const cell = town.legend[ch];
      if (cell === undefined) {
        add(
          "town.json",
          `layout.${String(y)}`,
          `${String(x + 1)} 文字目の「${ch}」が legend にありません`,
        );
      } else if (cell.kind === "location") {
        cellCounts.set(cell.locationKindId, (cellCounts.get(cell.locationKindId) ?? 0) + 1);
      }
    }
  });
  for (const [ch, cell] of Object.entries(town.legend)) {
    if (cell.kind === "location" && !has(locationKinds, cell.locationKindId)) {
      add("town.json", `legend.${ch}`, `立地「${cell.locationKindId}」がありません`);
    }
    if (cell.kind === "landmark" && !has(town.landmarks, cell.landmarkId)) {
      add("town.json", `legend.${ch}`, `目印「${cell.landmarkId}」が landmarks にありません`);
    }
  }
  for (const kind of locationIds) {
    if ((cellCounts.get(kind) ?? 0) === 0)
      add("town.json", "layout", `立地「${kind}」のマスがありません`);
  }
  for (const key of Object.keys(town.locationWeights)) {
    if (!has(locationKinds, key))
      add("town.json", `locationWeights.${key}`, `立地「${key}」がありません`);
  }
  if (!(Object.values(town.locationWeights).reduce((a, b) => a + b, 0) > 0)) {
    add("town.json", "locationWeights", "重みの合計を0より大きくしてください");
  }
  bots.companies.forEach((company, i) => {
    if (!has(formats, company.formatId))
      add(
        "bots.json",
        `companies.${String(i)}.formatId`,
        `業態「${company.formatId}」がありません`,
      );
    if (!has(bots.personalities, company.personalityId)) {
      add(
        "bots.json",
        `companies.${String(i)}.personalityId`,
        `性格「${company.personalityId}」がありません`,
      );
    }
  });
  for (const [personalityId, p] of Object.entries(bots.personalities)) {
    const at = `personalities.${personalityId}`;
    if (p.priceLevel < p.priceRange.min || p.priceLevel > p.priceRange.max) {
      add("bots.json", `${at}.priceLevel`, "priceRange の中にしてください");
    }
    if (p.priceRange.min < rules.priceLevel.min || p.priceRange.max > rules.priceLevel.max) {
      add("bots.json", `${at}.priceRange`, "rules.json の priceLevel の幅の中にしてください");
    }
  }

  if (issues.length > 0) throw new ContentValidationError(issues);
  return {
    rules,
    locationKinds,
    // 業態のキーはファイル名（拡張子なし）で、そのまま業態の ID になる
    formats,
    equipmentTypes,
    interiorTiers: fixtures.interiorTiers,
    exteriorTiers: fixtures.exteriorTiers,
    seats: fixtures.seats,
    town,
    managers,
    bots,
    customers,
    traitTags,
    delegate,
    plBenchmarks,
  };
}
