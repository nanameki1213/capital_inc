// ContentSource の実装（application の ports：docs/design/content-and-validation.md 2章）。
import type { ContentSource } from "@capital-inc/application";
import type { MasterData } from "@capital-inc/domain";
import bots from "@capital-inc/content/data/bots.json";
import customers from "@capital-inc/content/data/customers.json";
import delegate from "@capital-inc/content/data/delegate.json";
import equipment from "@capital-inc/content/data/equipment.json";
import fixtures from "@capital-inc/content/data/fixtures.json";
import cafe from "@capital-inc/content/data/formats/cafe.json";
import locations from "@capital-inc/content/data/locations.json";
import managers from "@capital-inc/content/data/managers.json";
import plBenchmarks from "@capital-inc/content/data/pl-benchmarks.json";
import rules from "@capital-inc/content/data/rules.json";
import town from "@capital-inc/content/data/town.json";
import traitTags from "@capital-inc/content/data/trait-tags.json";
import { parseContent, type RawContent } from "./parse";

/** packages/content の JSON（ビルドのときに取り込む）。業態を足したら、ここにも足す。 */
export const bundledContent: RawContent = {
  rules,
  locations,
  formats: { cafe },
  equipment,
  fixtures,
  town,
  managers,
  bots,
  customers,
  delegate,
  traitTags,
  plBenchmarks,
};

/** 生のデータを渡して作る。最初の load() で1回だけ検証し、結果を覚えておく。 */
export function createContentSource(raw: RawContent): ContentSource {
  let cached: MasterData | undefined;
  return {
    load() {
      cached ??= parseContent(raw);
      return cached;
    },
  };
}

/** packages/content の JSON を読み込んで検証する。 */
export function createBundledContentSource(): ContentSource {
  return createContentSource(bundledContent);
}
