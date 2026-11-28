import { cafeMasterData } from "@capital-inc/domain/test-support";
import { describe, expect, it } from "vitest";
import type bots from "@capital-inc/content/data/bots.json";
import type customers from "@capital-inc/content/data/customers.json";
import type delegate from "@capital-inc/content/data/delegate.json";
import type equipment from "@capital-inc/content/data/equipment.json";
import type fixtures from "@capital-inc/content/data/fixtures.json";
import type cafe from "@capital-inc/content/data/formats/cafe.json";
import type locations from "@capital-inc/content/data/locations.json";
import type managers from "@capital-inc/content/data/managers.json";
import type plBenchmarks from "@capital-inc/content/data/pl-benchmarks.json";
import type rules from "@capital-inc/content/data/rules.json";
import type town from "@capital-inc/content/data/town.json";
import type traitTags from "@capital-inc/content/data/trait-tags.json";
import { ContentValidationError, parseContent, type ContentIssue, type RawContent } from "./parse";
import { bundledContent, createContentSource } from "./source";

/** JSON のファイルの型（resolveJsonModule が import から作る型）。 */
interface Raw {
  rules: typeof rules;
  locations: typeof locations;
  formats: { cafe: typeof cafe };
  equipment: typeof equipment;
  fixtures: typeof fixtures;
  town: typeof town;
  managers: typeof managers;
  bots: typeof bots;
  customers: typeof customers;
  delegate: typeof delegate;
  traitTags: typeof traitTags;
  plBenchmarks: typeof plBenchmarks;
}

/** JSON の写しを作り、一部を書きかえる（元のデータは変えない）。 */
function edited(change: (raw: Raw) => void): RawContent {
  // bundledContent は JSON をそのまま並べたものなので、JSON の型として写せる
  const copy = JSON.parse(JSON.stringify(bundledContent)) as Raw;
  change(copy);
  return copy;
}

/** 型にない欄を足したり、型の違う値を入れたりするための入れ物。 */
const loose = (o: object) => o as Record<string, unknown>;

function issuesOf(raw: RawContent): ContentIssue[] {
  try {
    parseContent(raw);
  } catch (e) {
    if (e instanceof ContentValidationError) return [...e.issues];
    throw e;
  }
  return [];
}

describe("packages/content の JSON", () => {
  it("検証を通り、テスト用のマスターデータとまったく同じになる（どちらかだけを直すと落ちる）", () => {
    expect(parseContent(bundledContent)).toEqual(cafeMasterData);
  });

  it("ContentSource は1回だけ検証し、同じものを返す", () => {
    const source = createContentSource(bundledContent);
    expect(source.load()).toBe(source.load());
  });
});

describe("1つのファイルの中の検証", () => {
  it("余分な欄はエラーにする（書き間違いに気づくため）", () => {
    const issues = issuesOf(
      edited((r) => {
        loose(r.rules).startingCahs = 1;
      }),
    );
    expect(issues).toContainEqual(expect.objectContaining({ file: "rules.json" }));
  });

  it("欄がない、型が違う", () => {
    expect(
      issuesOf(
        edited((r) => {
          Reflect.deleteProperty(r.town, "name");
        }),
      ),
    ).toContainEqual(expect.objectContaining({ file: "town.json", path: "name" }));
    expect(
      issuesOf(
        edited((r) => {
          loose(r.rules).graceWeeks = "4";
        }),
      ),
    ).toContainEqual(expect.objectContaining({ file: "rules.json", path: "graceWeeks" }));
  });

  it("お金は0以上の整数、割合は0〜1", () => {
    expect(
      issuesOf(
        edited((r) => {
          r.rules.startingCash = 100.5;
        }),
      ),
    ).toContainEqual(expect.objectContaining({ path: "startingCash" }));
    expect(
      issuesOf(
        edited((r) => {
          r.rules.residualRate = 1.5;
        }),
      ),
    ).toContainEqual(expect.objectContaining({ path: "residualRate" }));
  });

  it("段階はちょうど4つで、上の段階ほど値段が高い", () => {
    expect(
      issuesOf(
        edited((r) => {
          r.fixtures.interiorTiers.pop();
        }),
      ),
    ).toContainEqual(expect.objectContaining({ file: "fixtures.json" }));
    const swapped = issuesOf(
      edited((r) => {
        loose(r.equipment.oven.tiers[1] ?? {}).price = 100_000;
      }),
    );
    expect(swapped).toContainEqual(
      expect.objectContaining({
        file: "equipment.json",
        message: "上の段階ほど値段を高くしてください",
      }),
    );
  });

  it("幅は min ≤ max、価格の標準は幅の中で刻みに合う", () => {
    expect(
      issuesOf(
        edited((r) => {
          r.locations.station.weeklyRent = { min: 2, max: 1 };
        }),
      ),
    ).toContainEqual(
      expect.objectContaining({ file: "locations.json", path: "station.weeklyRent" }),
    );
    expect(
      issuesOf(
        edited((r) => {
          r.rules.priceLevel.default = 102;
        }),
      ),
    ).toContainEqual(
      expect.objectContaining({
        path: "priceLevel",
        message: "default − min が step の倍数になっていません",
      }),
    );
  });
});

describe("街の区画の検証（#79）", () => {
  it("行の数・文字の数・legend にない文字・ない立地・ない目印を見つける", () => {
    expect(
      issuesOf(
        edited((r) => {
          r.town.layout.pop();
        }),
      ),
    ).toContainEqual(expect.objectContaining({ file: "town.json", path: "layout" }));
    expect(
      issuesOf(
        edited((r) => {
          r.town.layout[0] = "=b..rrrrrr=rrrrr..b";
        }),
      ),
    ).toContainEqual(
      expect.objectContaining({
        path: "layout.0",
        message: "20 文字にしてください（いまは 19 文字）",
      }),
    );
    expect(
      issuesOf(
        edited((r) => {
          r.town.layout[0] = "=b..rrrrrr=rrrrr..bX";
        }),
      ),
    ).toContainEqual(
      expect.objectContaining({
        path: "layout.0",
        message: "20 文字目の「X」が legend にありません",
      }),
    );
    expect(
      issuesOf(
        edited((r) => {
          loose(r.town.legend.e).locationKindId = "airport";
        }),
      ),
    ).toContainEqual(expect.objectContaining({ path: "legend.e" }));
    expect(
      issuesOf(
        edited((r) => {
          Reflect.deleteProperty(r.town.landmarks, "station");
        }),
      ),
    ).toContainEqual(expect.objectContaining({ path: "legend.S" }));
  });

  it("どれかの立地のマスがなくなると、エラーにする", () => {
    const issues = issuesOf(
      edited((r) => {
        r.town.layout = r.town.layout.map((row) => row.replaceAll("b", "."));
      }),
    );
    expect(issues).toContainEqual({
      file: "town.json",
      path: "layout",
      message: "立地「suburban」のマスがありません",
    });
  });
});

describe("ファイルをまたいだ検証", () => {
  it("最初の業態、区分の設備、メニューの区分がそろっていること", () => {
    expect(
      issuesOf(
        edited((r) => {
          r.rules.startingFormatId = "ramen";
        }),
      ),
    ).toContainEqual({
      file: "rules.json",
      path: "startingFormatId",
      message: "業態「ramen」がありません",
    });
    expect(
      issuesOf(
        edited((r) => {
          r.formats.cafe.categories.drink.equipmentTypeId = "espresso";
        }),
      ),
    ).toContainEqual({
      file: "formats/cafe.json",
      path: "categories.drink.equipmentTypeId",
      message: "設備「espresso」がありません",
    });
    expect(
      issuesOf(
        edited((r) => {
          r.formats.cafe.menu.toast.categoryId = "dessert";
        }),
      ),
    ).toContainEqual(expect.objectContaining({ path: "menu.toast.categoryId" }));
  });

  it("立地との相性のキーは、立地とちょうど同じ", () => {
    expect(
      issuesOf(
        edited((r) => {
          Reflect.deleteProperty(r.formats.cafe.locationAffinity, "suburban");
        }),
      ),
    ).toContainEqual(
      expect.objectContaining({ file: "formats/cafe.json", path: "locationAffinity" }),
    );
  });

  it("bot の業態・性格があり、価格がその性格の幅と決められた幅の中にある", () => {
    expect(
      issuesOf(
        edited((r) => {
          loose(r.bots.companies[0] ?? {}).personalityId = "lazy";
        }),
      ),
    ).toContainEqual(
      expect.objectContaining({ file: "bots.json", path: "companies.0.personalityId" }),
    );
    expect(
      issuesOf(
        edited((r) => {
          r.bots.personalities.premium.priceLevel = 100;
        }),
      ),
    ).toContainEqual(expect.objectContaining({ path: "personalities.premium.priceLevel" }));
    expect(
      issuesOf(
        edited((r) => {
          r.bots.personalities.premium.priceRange.max = 140;
        }),
      ),
    ).toContainEqual(expect.objectContaining({ path: "personalities.premium.priceRange" }));
  });

  it("問題はすべて集めてから、まとめて返す。メッセージにファイルと欄が出る", () => {
    const raw = edited((r) => {
      r.rules.startingFormatId = "ramen";
      loose(r.bots.companies[0] ?? {}).formatId = "ramen";
    });
    expect(issuesOf(raw)).toHaveLength(2);
    expect(() => parseContent(raw)).toThrow(/rules\.json startingFormatId/);
  });
});
