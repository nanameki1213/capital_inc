# 街の区画（駅を中心にした立地のまとまり）

- 状態：承認済み（2026-11-28、オーナー）
- issue：#79（親エピック #3）
- 層：主 C（関係 B）
- フェーズ：1（街の作り方は all で使う。フェーズ2以降は街が増える）

前提の設計：`docs/design/store-location.md`（#13）、`docs/design/initial-state-and-listings.md`（#45 の 3章）、`docs/design/customer-visits.md`（#51 の競合）、`docs/design/balance-phase1.md`（#75）、`docs/design/presenters.md`（#78 の地図）、`docs/design/content-and-validation.md`（#77）
きっかけ：#78 の未決事項1（街の区画は、別の詳細設計で出す：2026-11-28 オーナー判断）。オーナーの指示「地図はアイソメトリックな3Dで、カジュアルに」。
architecture 8.2 の「domain の詳細設計」です。表示用データ（#78）の地図にも、区画の分を足します。

---

## 背景
- いまの物件の位置は、立地の種類に関係なく、地図（20 × 12マス）の上にばらばらに決まる（#45 の 3章）。そのため、アイソメトリックな地図で駅前の隣に郊外の店が並び、まとまった街並みに見えない。
- 立地の種類は4つ：駅前（オフィス街を含む）、商店街、住宅地、郊外の大通り沿い（#13）。
- 競合は、4マス以内の同じ業態の店と客を取り合う（#51）。駅前は、競合で取り合いを強くする（#75 の決定）。

## 参考文献
- G2（Coffee Inc 2：人通り・家賃・競合の近さで場所を選ぶ）
- 一般的な日本の地方都市の形（駅を中心に商店街、そのまわりに住宅地、外側の幹線道路沿いに郊外型の店）。※特定の資料ではなく、常識としての街の形

## 提案

### 1. 街の形

駅を真ん中に置き、そこから外へ向かって、駅前 → 商店街 → 住宅地 → 郊外の大通り沿い、と区画が広がる。大通りが駅で十字に交わり、街の左右の端にはバイパス（大通り）が通る。

```
=b..rrrrrr=rrrrr..b=
=b.rrrrsss=ssrrrr.b=
=brrrrssss=sssrrrrb=
=brrrsssee=esssrrrb=
=brrrsseee=eessrrrb=
=brrrsseeSSeessrrrb=
=========SS=========
=brrrsseee=eessrrrb=
=brrrsssee=esssrrrb=
=brrrrssss=sssrrrrb=
=b.rrrrsss=ssrrrr.b=
=b..rrrrrr=rrrrr..b=
```

| 記号 | 意味 | マスの数 |
|---|---|---|
| `S` | 駅（建物。物件は置かない） | 4 |
| `e` | 駅前（オフィス街を含む） | 20 |
| `s` | 商店街 | 48 |
| `r` | 住宅地 | 84 |
| `b` | 郊外の大通り沿い | 22 |
| `=` | 大通り（物件は置かない） | 50 |
| `.` | 畑・空き地（物件は置かない） | 12 |

- 地図に同時に並ぶ物件は、空き物件6件 ＋ 店（bot 4〜9店、プレイヤー1〜3店）で、多くても20件ほど。どの区画にも十分な空きがある。
- 駅前の区画は、駅のまわり半径3マスに収まる。競合の影響の範囲（4マス）にほぼ全部が入るので、**駅前は自然に取り合いが強くなる**（#75 の決定に合う）。
- 住宅地は広く、店どうしが離れやすい。競合の少ない静かな立地になる。

### 2. マスターデータ（`town.json`）

区画は、**文字で描いた地図**として持つ。読みやすく、直しやすいため。

```json
{
  "name": "みなと市",
  "width": 20,
  "height": 12,
  "layout": ["=b..rrrrrr=rrrrr..b=", "…（12行）"],
  "legend": {
    "e": { "kind": "location", "locationKindId": "station" },
    "s": { "kind": "location", "locationKindId": "shoppingStreet" },
    "r": { "kind": "location", "locationKindId": "residential" },
    "b": { "kind": "location", "locationKindId": "suburban" },
    "=": { "kind": "road" },
    "S": { "kind": "landmark", "landmarkId": "station" },
    ".": { "kind": "empty" }
  },
  "landmarks": { "station": { "name": "みなと駅" } },
  "listingsShown": 6,
  "listingLifetimeWeeks": { "min": 2, "max": 3 },
  "locationWeights": { "station": 0.25, "shoppingStreet": 0.3, "residential": 0.25, "suburban": 0.2 }
}
```

```ts
// domain/contracts/master-data.ts の TownDef に足す
readonly layout: readonly string[];  // height 行 × width 文字
readonly legend: Readonly<Record<string, TownCellDef>>;
readonly landmarks: Readonly<Record<string, { readonly name: string }>>;

type TownCellDef =
  | { readonly kind: "location"; readonly locationKindId: LocationKindId }
  | { readonly kind: "road" }
  | { readonly kind: "landmark"; readonly landmarkId: string }
  | { readonly kind: "empty" };
```

**検証（#77 に足す）**
- `layout` が `height` 行で、どの行も `width` 文字。
- 使われている文字が、すべて `legend` にある。
- `legend` の立地が `locationKinds` にあり、4つの立地すべてに1マス以上ある。
- 目印（`landmark`）が `landmarks` にある。
- `locationWeights` が0より大きい立地には、置けるマスがある。

### 3. 物件の置き方（#45 の 3章を変える）

```ts
// packages/domain/store/town-layout.ts
/** 地図のマスの種類。 */
export function cellOf(town: TownDef, x: number, y: number): TownCellDef;
/** その立地の、物件を置けるマス（行の順、左から右）。 */
export function cellsOfKind(town: TownDef, kind: LocationKindId): readonly { readonly x: number; readonly y: number }[];
```

1. 立地の種類を、いまと同じく `locationWeights` の重みで選ぶ。
2. その立地の区画のマスのうち、ほかの物件がないマスから1つを乱数で選ぶ。
3. その区画に空きがなければ、空きのある立地だけで、もう一度重みで選びなおす。どの区画にも空きがなければエラー。
- 人通り・家賃・前金・席の決め方（立地の「良さ」q）は変えない。
- 駅・大通り・畑には物件を置かない。

### 4. 地図の表示用データ（#78 の `MapView` に足す）

```ts
interface MapView {
  // …いまの width、height、lots
  readonly tiles: readonly MapTile[];         // すべてのマス（行の順）。地面の見た目に使う
  readonly landmarks: readonly MapLandmark[]; // 駅などの建物
}
interface MapTile {
  readonly x: number; readonly y: number;
  readonly ground: "station" | "shoppingStreet" | "residential" | "suburban" | "road" | "empty" | "landmark";
}
interface MapLandmark {
  readonly id: string; readonly name: string;       // 「みなと駅」
  readonly x: number; readonly y: number;           // 左上のマス
  readonly width: number; readonly height: number;  // マスの数（駅は 2 × 2）
  readonly depth: number;                           // 描く順番の鍵（いちばん手前のマスの x ＋ y）
}
```

- 画面は、地面の種類で色や小物を変える。たとえば、駅前はビル街、商店街はアーケード、住宅地は家と木、郊外は広い駐車場、大通りは車、畑は緑。
- 大通りの向き（縦か横か、交差点か）は、まわりのマスから画面が決める。

### 5. バランスへの影響
- 立地ごとの人通り・家賃・前金は変えない。変わるのは、店どうしの近さ（競合）だけ。
- 駅前は店が近くに集まるので、競合に取られる客が増える。駅前が「一番楽な立地」になっていた点（#75 の未決事項1）が、やわらぐ見込み。
- 実装のあと、#75 のバランスのテストを回す。目標から外れたら、数字を直す案を出す（勝手には直さない）。

### 6. 含めないもの
- 街が2つ以上になったときの作り方（フェーズ2以降）。
- 大通りの交通量や、駅からの距離で人通りが変わること。人通りは、いまのとおり立地の種類ごとの幅で決める。

## 楽しさへの効き方
- カジュアルな地図：駅を中心に街並みがまとまり、どこが駅前でどこが住宅地か、見ただけでわかる。
- 選択肢が増える快感：「人が多いが競合だらけの駅前」と「静かだが客の少ない住宅地」の違いが、地図の上で目に見える。

## トレードオフ
- 区画を決めると、街の見た目はまとまるが、毎回同じ形の街になる（物件の位置と順番は、シードで変わる）。街の形を変えるには、`town.json` の地図を描きなおす。
- 駅前は競合が強くなり、立地の差がはっきりする。代わりに、駅前で bot とぶつかりやすくなる。

## もっともらしさのチェック
- 駅前にオフィスと店が集まり、その外に商店街、さらに外に住宅地、街のはずれの大通り沿いに郊外型の店、は日本の地方都市の常識に沿う。

## 再現しないものへの配慮
- 街と駅の名前は架空にする（「みなと市」「みなと駅」）。実在の街に似せない。

## 承認のときに決まったこと（2026-11-28、すべて提案どおり）
1. （決定：提案どおり）区画を「文字で描いた地図」で持つ案（2章）でよいか。
2. （決定：提案どおり）街の形（1章）でよいか。
3. （決定：提案どおり）区画に空きがないとき、ほかの立地で選びなおす案（3章）でよいか。
