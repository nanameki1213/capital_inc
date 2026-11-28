# マスターデータの JSON と Zod での検証

- 状態：承認済み（2026-11-28、オーナー）
- issue：#77（親エピック #2）
- 層：該当なし（データの読み込みと検証。ゲームのルールは持たない）
- フェーズ：all（フェーズ1はカフェの1業態だけ）

前提の設計：`docs/design/contracts.md`（#39 の 6章、9章）、`docs/design/initial-state-and-listings.md`（#45 の 6章）、`docs/architecture.md` 3章・5.3、`docs/coding-rules.md` 1章・2章
関係する決定：#45〜#76 で決めたマスターデータの数字（いまは `packages/domain/test-support/cafe-master-data.ts` にだけある）
architecture 8.2 の「adapters の詳細設計」です。

---

## 背景
- マスターデータの数字は、いまはテスト用のマスターデータ（TypeScript）にしかない。ゲームを動かすには、`packages/content/data/` の JSON に置き、adapters が Zod で検証して `MasterData` として渡す必要がある（architecture 3章、5.3）。
- coding-rules 1章：外から来るデータは `unknown` で受けて、Zod で検証する。
- coding-rules 2章：バランスに関わる数値と、ゲーム内に表示するテキストは、コードに直書きせず content に置く。

## 参考文献
- 触れていない（ソフトウェアの設計のため）。

## 提案

### 1. ファイルの置き方（`packages/content/data/`）

| ファイル | 中身（`MasterData` の欄） |
|---|---|
| `rules.json` | `rules`（最初の現金、工事の週数、減価償却、リース、猶予、価格の幅、時給の幅、乱数のぶれ、営業時間、店員の上限、士気） |
| `locations.json` | `locationKinds`（4つの立地） |
| `formats/cafe.json` | `formats` のカフェ1つ（区分、メニュー、立地との相性、特徴、デフォルトの人数、時給の相場） |
| `equipment.json` | `equipmentTypes`（コーヒーの機械、オーブン） |
| `fixtures.json` | `interiorTiers`、`exteriorTiers`、`seats` |
| `town.json` | `town` |
| `managers.json` | `managers`（名前の候補、候補の数、能力の幅、給料、育ち方） |
| `bots.json` | `bots`（性格、会社） |
| `customers.json` | `customers`（客の来店と満足度、評判の係数） |
| `delegate.json` | `delegate`（任された店長の判断の係数） |
| `trait-tags.json` | `traitTags`（いまは空） |

- 業態は `formats/` に1ファイルずつ置く。業態が増えたら（フェーズ4）、ファイルを足すだけにする。
- ID は JSON の中では、ただの文字列（例：`"cafe"`、`"coffeeMachine"`、`"station"`）。
- お金は円の整数。割合は小数（0.1 なら1割）。
- 段階のある欄（設備・内装・外装）は、長さ4の配列。
- 値は、いまのテスト用のマスターデータ（#45〜#76 で承認された数字）をそのまま写す。

### 2. 検証の形（`packages/adapters/content/`）

```ts
// packages/adapters/content/schema.ts
/** JSON 1ファイルずつの Zod のスキーマ。検証したあと、ID をブランド型に、お金を Yen に変える。 */
export const rulesSchema: z.ZodType<Rules>;
export const locationKindsSchema: z.ZodType<MasterData["locationKinds"]>;
export const formatSchema: z.ZodType<FormatDef>;
// …ほかのファイルも同じ形

/** ファイルを1つにまとめた生のデータ（検証の前）。 */
export interface RawContent {
  readonly rules: unknown;
  readonly locations: unknown;
  readonly formats: Readonly<Record<string, unknown>>; // ファイル名（拡張子なし）→ 中身
  readonly equipment: unknown;
  readonly fixtures: unknown;
  readonly town: unknown;
  readonly managers: unknown;
  readonly bots: unknown;
  readonly customers: unknown;
  readonly delegate: unknown;
  readonly traitTags: unknown;
}

// packages/adapters/content/parse.ts
export type ContentIssue = { readonly file: string; readonly path: string; readonly message: string };
export class ContentValidationError extends Error { readonly issues: readonly ContentIssue[] }

/** 生のデータを検証して MasterData にする。問題があれば、すべてを集めて ContentValidationError を投げる。 */
export function parseContent(raw: RawContent): MasterData;

// packages/adapters/content/source.ts
/** packages/content の JSON を読み込んで検証する ContentSource（application の ports）。 */
export function createBundledContentSource(): ContentSource;
/** テストなどで、生のデータを渡して作る。 */
export function createContentSource(raw: RawContent): ContentSource;
```

- JSON は、adapters から `@capital-inc/content/data/*.json` として import する（ビルドのときに取り込む）。実行中のファイルの読み込みはしない。adapters の `tsconfig.json` で `resolveJsonModule` を有効にする。
- Zod は adapters の依存に足す（domain には入れない：architecture 4章）。
- `load()` は、最初の呼び出しで1回だけ検証し、結果を覚えておく。

### 3. 1つのファイルの中で調べること

| 種類 | 例 |
|---|---|
| 型と必須の欄 | 欄がない・余分な欄がある・型が違う（余分な欄もエラーにする：書き間違いに気づくため） |
| お金 | 0以上の整数（安全な範囲） |
| 割合 | 0以上1以下（残存価値、違約金、借りなおし、乱数のぶれ、立ち寄る割合、初めての客の割合 など） |
| 幅（`Range`） | min ≤ max |
| 段階 | ちょうど4つ。上の段階ほど値段が高い（設備・内装・外装） |
| 週の数・人数 | 1以上の整数（工事、減価償却、リース、猶予、店員の上限 など） |
| 価格の幅 | min ≤ default ≤ max、(default − min) が step の倍数 |
| 名前 | 空でない文字列（表示に使うため） |

### 4. ファイルをまたいで調べること（すべて読んでから）

| 調べること |
|---|
| `rules.startingFormatId` が、業態にある |
| 業態の区分の `equipmentTypeId` が、設備にある |
| メニューの `categoryId` が、その業態の区分にある。区分ごとにメニューが1つ以上ある |
| 業態の `locationAffinity` のキーが、立地とちょうど同じ |
| 街の `locationWeights` のキーが、立地にある。重みの合計が0より大きい |
| bot の会社の `formatId` と `personalityId` が、業態と性格にある |
| bot の性格の `initialTier` が1〜4。`priceLevel` が `priceRange` の中。`priceRange` が `rules.priceLevel` の幅の中 |
| 特徴のタグ（`traits`、設備の `cookingMethods`）が、`traitTags` にある |

- 問題はすべて集めてから、まとめてエラーにする。どのファイルの、どの欄かを `ContentIssue` で示す。

### 5. テスト用のマスターデータとのずれを防ぐ

- domain のテストは、これからもテスト用のマスターデータ（`test-support/cafe-master-data.ts`）で行う。domain は JSON を import できないため（architecture 4章）。
- そのかわり、adapters のテストで「**JSON を検証した結果が、テスト用のマスターデータと同じ**」ことを確かめる。どちらかだけを直すと、このテストが落ちる。

### 6. 含めないもの
- セーブデータの検証（保存と読み込みの詳細設計で別に出す）。
- 表示用データ（presenters）。
- マスターデータの版（フェーズ1は1つだけ。セーブデータがマスターデータの ID を参照するので、ID を変えるときの扱いは保存の設計で決める）。

## 楽しさへの効き方
- 直接の楽しさはない。バランスの数字を、コードを触らずに JSON だけで直せるようになる（バランスの調整の速さ）。

## トレードオフ
- 余分な欄もエラーにすると、書き間違いには気づけるが、欄を足すときに型とスキーマを同時に直す手間がかかる。
- JSON とテスト用のマスターデータの2か所に数字があるので、直すときは両方を直す必要がある（5章のテストで、ずれに気づける）。

## もっともらしさのチェック
- 触れていない。

## 再現しないものへの配慮
- 名前（街、会社、店、メニュー、設備）は架空の一般名詞のまま写す（`docs/game-design.md` 5.5）。

## 承認のときに決まったこと（2026-11-28、すべて提案どおり）
1. （決定：提案どおり）余分な欄をエラーにしてよいか（3章）。
2. （決定：提案どおり）JSON とテスト用のマスターデータの2か所に数字を持ち、テストでずれを見つける形（5章）でよいか。代わりに、テスト用のマスターデータを adapters から作り、domain のテストに渡す案もある（domain のテストが adapters に依存することになる）。
3. （決定：提案どおり）ファイルの分け方（1章）でよいか。
