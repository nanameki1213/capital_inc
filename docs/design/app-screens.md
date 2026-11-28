# 画面（React ＋ Vite、アイソメトリックな3Dの地図）

- 状態：承認済み（2026-11-28、オーナー）
- issue：#80（親エピック #3）
- 層：主 C（関係 A）
- フェーズ：1（画面の骨組みは all で使う）

前提の設計：`docs/architecture.md` 2章・4章・5.4、`docs/design/presenters.md`（#78）、`docs/design/town-zoning.md`（#79）、`docs/design/week-progression.md`（#12）、`docs/decisions/2026-11-21-phase1-open-items.md`（E5：まず PC のブラウザ、横長の画面）
オーナーの指示（2026-11-28）：**地図はアイソメトリックな3Dで、カジュアルに。**
architecture 8.2 の「app の詳細設計」です。

---

## 背景
domain・application・adapters で、フェーズ1のゲームは「ボタンで1週ずつ進める」ところまで動く。画面がないので、まだ遊べない。決まっていることは次のとおり。
- UI は React ＋ Vite（architecture 2章）。
- 画面は表示用データ（ViewModel）を表示し、Command を送るだけ。domain を直接 import しない（architecture 4章、5.4）。
- 実時間を扱ってよいのは app だけ（architecture 5.4）。
- 「次の週へ」ボタンで1週ずつ進める。押すたびに、週の結果の画面を必ず出す（#12）。
- まず PC のブラウザ、横長の画面（E5）。

## 参考文献
- G1（Coffee Inc 2：地図の上に店を置き、報告書で経営を見せる）
- アイソメトリックな街づくりゲームの一般的な見せ方（真上から斜めに見下ろす、回転しないカメラ、ローポリゴンの建物）。※特定の作品の見た目は写さない

## 提案

### 1. 使うもの

| 用途 | 使うもの | 版 |
|---|---|---|
| 画面 | React、React DOM | 19.3.1 |
| ビルドと開発サーバ | Vite、`@vitejs/plugin-react` | 8.4.0、6.3.0 |
| 3D | three.js | 0.187.0 |
| React で 3D を書く | `@react-three/fiber` | 9.8.2 |
| カメラ・操作・文字の部品 | `@react-three/drei` | 10.7.9 |
| 画面のテスト | Vitest ＋ `@testing-library/react` ＋ jsdom | 16.3.3、31.0.1 |
| lint | `eslint-plugin-react-hooks` | 7.1.1 |

- three.js と react-three-fiber は、React の書き方のまま3Dを組めて、地図を部品に分けやすいため。
- 建物は外のモデルのファイルを使わず、箱や円柱を組み合わせた**ローポリゴン**で、コードで作る。ファイルの読み込みや権利の心配がなく、段階や会社の色を数字で変えられるため。
- 見た目は「カジュアル」：やわらかい色（パステル）、丸みのある形、影は1方向の柔らかい影だけ。

### 2. フォルダ（architecture 5.4）

```
packages/app/
├── index.html
├── vite.config.ts
├── main.tsx            全体の組み立て（ContentSource を作り、ゲームを始める）
├── game/               ゲームの進行を持つ（Command を送る、次の週へ、表示用データを作る）
├── ui/
│   ├── screens/        タイトル、ゲーム、倒産
│   ├── panels/         右の操作の欄（物件、店の詳細、店舗損益計算書、店長）
│   ├── dialogs/        出店、週の結果
│   ├── map/            アイソメトリックな3Dの地図
│   └── parts/          ボタン、数字のカードなどの小さな部品
└── styles/             色や大きさの決まり（CSS の変数）
```

- いまはシミュレーションを**画面と同じスレッド**で動かす。1週の計算は軽いため。早送り（自動で進むモード、オフライン進行）を作るときに、`worker/` に移すか決める（#6）。

### 3. ゲームの進行（`game/`）

```ts
// packages/app/game/controller.ts
interface GameSnapshot {
  readonly header: HeaderView;
  readonly map: MapView;
  readonly managers: ManagersView;
  readonly gameOver: GameOverView | null;
  readonly weekResult: WeekResultView | null;   // 「次の週へ」のあとだけ。閉じたら null
}

interface GameController {
  getSnapshot(): GameSnapshot;
  subscribe(listener: () => void): () => void;   // React の useSyncExternalStore で読む
  send(command: Command): { readonly ok: true } | { readonly ok: false; readonly message: string };
  nextWeek(): void;                              // tick を1回呼び、週の結果を出す
  closeWeekResult(): void;
  storeDetail(storeId: string): StoreDetailView;  // 選んだときだけ作る
  storePl(storeId: string, period: PlPeriod): StorePlView;
  openingPlan(propertyId: string): OpeningPlanView;
  openingCost(plan: OpeningPlanInput): OpeningCostView;
}

function createGame(content: MasterData, seed: number): GameController;
```

- ゲームの状態（GameState）は、このコントローラーの中だけに持つ。画面の部品は、表示用データだけを受け取る。
- Command を送るたび、「次の週へ」のたびに、表示用データを作りなおして、画面に知らせる。
- シードは、新しいゲームを始めるときに、実時間から作る（app だけが実時間を使える）。

### 4. 画面と ID のあいだ（adapters に足すもの）

表示用データの ID はただの文字列で、Command の ID はブランド型（`StoreId` など）。app は domain を import できないので、型を変える場所がない。そこで、adapters に次の2つを足す。

```ts
// packages/adapters/commands/builders.ts
/** 表示用データの文字列の ID から、Command を作る。ID をブランド型に変えるのはここだけ。 */
export const commands = {
  openStore(plan: OpeningPlanInput): Command;
  setPriceLevel(storeId: string, priceLevel: number): Command;
  setStaffCount(storeId: string, count: number): Command;
  setHourlyWage(storeId: string, hourlyWage: number): Command;
  appointManager(storeId: string, candidateId: string): Command;
  assignManager(storeId: string, managerId: string): Command;
  dismissManager(managerId: string): Command;
  setManagerSalary(managerId: string, weeklySalary: number): Command;
  setDelegation(storeId: string, duty: "staffCount" | "priceLevel", delegated: boolean): Command;
  closeStore(storeId: string): Command;
};

// packages/adapters/presenters/command-error.ts
/** 受け付けられなかった操作の理由を、画面に出す一言にする（例：「お金が 123.4万円 足りません」）。 */
export function presentCommandError(error: CommandError): string;
```

- お金の値（時給、給料）は、画面からは数として渡し、`yen()` で整数か確かめてから Command にする。

### 5. 画面の流れ

```
タイトル ──「はじめる」──→ ゲーム画面 ──「次の週へ」──→ 週の結果（必ず出る）──「閉じる」──┐
                              ↑                                                              │
                              └──────────────────────────────────────────────────────────────┘
                              │
                              └─（倒産したら）──→ 倒産の画面 ──「タイトルへ」──→ タイトル
```

### 6. ゲーム画面の配置（PC の横長：E5）

```
┌──────────────────────────────────────────────────────────────────────────┐
│ 第12週   わたしの会社   現金 523.4万円   店 1   ［あと2週で倒産します］  │ ← 上の帯（HeaderView）
├───────────────────────────────────────────────┬──────────────────────────┤
│                                               │ 右の欄（選んだものによって変わる）│
│                                               │                          │
│        アイソメトリックな3Dの街の地図         │ ・空き物件：人通り、家賃、│
│        （MapView）                            │   前金、期限、［出店する］│
│                                               │ ・自分の店：タブで切り替え│
│                                               │   ［調整］［損益］［店長］│
│                                               │ ・競合の店：価格、混み具合│
│                                               │ ・何も選んでいない：      │
│                                               │   物件と店の一覧          │
│                                               ├──────────────────────────┤
│                                               │        ［ 次の週へ ］     │
└───────────────────────────────────────────────┴──────────────────────────┘
```

- 最小の画面の幅は 1280 × 720 を目安にする。右の欄は幅 360px で固定し、地図が残りを使う。
- 「何も選んでいない」ときの右の欄には、物件と店の一覧を出す。地図をうまく押せない人でも、一覧から同じ操作ができる（わかりやすさ：#11）。

### 7. 地図（アイソメトリックな3D：`ui/map/`）

**カメラと操作**
- 平行投影のカメラ（遠近感なし）。真上から 35.26°（アイソメトリックの角度）傾け、45° 回した向きで見下ろす。
- 操作は、ドラッグで地図を動かす、ホイールで寄る・引く、だけ。カメラは回さない（カジュアルさと、迷わないため）。
- 寄れる・引ける幅と、動かせる範囲を、街の外に出ない幅に絞る。

**地面（`MapView.tiles`）**
- 1マスを1つの低い箱で描く。数が多いので、同じ形をまとめて描く（インスタンス描画）。
- 地面の色：駅前は明るい灰色の石畳、商店街は赤茶のれんが、住宅地はうすい緑、郊外は灰色の駐車場、大通りは濃い灰色（白い線つき）、畑は緑。

**建物（`MapView.lots`、`MapView.landmarks`）**

| 種類 | 見た目 |
|---|---|
| 空き物件 | 地面の上に「空き物件」の小さな立て札 |
| 工事中 | 足場（細い柱の組み合わせ）と、白い囲い |
| 自分の店・競合の店 | 箱の建物に屋根。大きさ（small / medium / large）で幅と高さを変える。屋根と日よけの色は会社の色（`colorKey`）。外装の段階（`style`）で飾りを足す：2で日よけ、3で看板、4で屋上の植木 |
| 閉店 | 灰色の建物に、板を打ちつけた窓 |
| 駅 | 2 × 2マスの大きな建物に時計 |

- 混み具合（`busy`）：店の前に、小さな丸い人を、空いている 0人 / ふつう 2人 / 混んでいる 5人 置き、ゆっくり揺らす。
- 札（`badge`）：建物の上に、小さな吹き出しで出す（「工事中 あと2週」「満席」「まもなく消えます」）。
- 押したときと、マウスを乗せたとき：建物を少し持ち上げ、ふちを光らせる。押すと、右の欄にその物件・店を出す。
- 名前（`label`）は、選んだ建物と、マウスを乗せた建物にだけ出す（地図がごちゃごちゃしないように）。
- 描く順番は、3D の奥行きで自然に決まるので、`depth` は重なりの確認と、一覧の並びに使う。

**色（会社の色）**：`player` は明るい青緑、`rival1`〜`rival3` はオレンジ・紫・黄。色は `styles/` の CSS の変数と、地図の色の表を1か所で決める。

### 8. 右の欄（`ui/panels/`）

| 欄 | 中身（表示用データ） | 送る Command |
|---|---|---|
| 物件 | 人通り、家賃、前金、席の上限、期限、標準で出したときのお金（`MapLot.listing`） | ［出店する］で出店の画面を開く |
| 店の詳細：調整 | 状態、評判、士気、価格（選択肢と、上げ下げしたときの向きの矢印）、店員の人数・時給、詰まりの一言、先週の客と売上、設備の段階、任せる切り替え（`StoreDetailView`） | `setPriceLevel`、`setStaffCount`、`setHourlyWage`、`setDelegation`、`closeStore`（確かめの一言のあと） |
| 店の詳細：損益 | 店舗損益計算書（期間の切り替え、目安の色、客数・客単価・取りこぼし、満足度の内訳、純利益の小さな折れ線）（`StorePlView`） | なし |
| 店の詳細：店長 | 店長の名前・能力・給料、候補の一覧（`StoreDetailView.manager`、`ManagersView`） | `appointManager`、`assignManager`、`dismissManager`（確かめの一言のあと）、`setManagerSalary` |
| 競合の店 | 会社の名前、価格の水準、混み具合 | なし |

- 価格・人数・時給・給料は、刻みのあるつまみ（スライダー）と、± のボタンで動かす。動かすたびに Command を送る（1週間の操作の回数に制限はない：B1）。
- 任されている項目は、つまみの横に「店長に任せています」と出す。手で動かすと任せるのが外れることを、その場で一言出す（D8）。
- 受け付けられなかった操作は、`presentCommandError` の一言を、右下に数秒出す。

### 9. 出店の画面（`ui/dialogs/opening`）

- 物件の情報、設備の種類ごとの段階と「買う / リース」、内装・外装の段階、席の数を選ぶ。
- 選ぶたびに `openingCost` を作りなおし、前金・工事代・合計・週のリース料、「あと 〇〇 足りません」を出す。足りなければ［出店する］を押せない。
- **設備（種類ごと）と内装の段階は、絵で見せる**（2026-11-28 オーナー指示）。選択肢ごとに小さな絵を付け、選んでいる段階を大きな絵でも見せる。絵は外の画像ファイルを使わず、コードで描く SVG（`ui/illustrations/`）。上の段階ほど大きく立派になる（コーヒーの機械：ドリップ → 1口 → 2口 → 3口とグラインダー、オーブン：トースター → 窓つき → 2段 → 石窯、内装：簡素 → 木の床と椅子 → 照明・ソファ・植木 → れんがの壁・本棚）。外装は、まだ絵にしない。
- **前に出店したときに選んだ段階を、次の出店の画面で最初から選んでおく**（2026-11-28 オーナー指示）。覚えるのは、設備の種類ごとの段階と買い方（買う / リース）、内装・外装の段階。席の数は物件の広さで変わるので覚えない。初めての出店は、すべて標準で買う。覚えるのは画面の側（`game/controller.ts`）で、ゲームの状態とルールは変えない。

### 10. 週の結果の画面（`ui/dialogs/week-result`）

- 「次の週へ」を押すたびに必ず出す（#12）。週間売上高・週間純利益・CF の3つを大きな数字のカードで出し、先週との差を上向き・下向きの印と色で添える。
- その下に、その週のお知らせ（`notices`）を並べる。自分の店・競合・警告で、印の色を変える。お知らせを押すと、その店を地図で選んだ状態にする。
- ［閉じる］で地図に戻る。キーボードの Enter でも閉じられる（毎週押すので）。

### 11. 倒産の画面
- `GameOverView` の数字と短い一言だけを出す（#76）。［タイトルへ］で戻る。

### 12. まだ入れないもの
- 保存と読み込み（保存の詳細設計で別に出す）。タイトルの「つづきから」は、そのときに足す。
- 自動で進むモード（#6）、チュートリアル（#22）、新聞（#24）、改装（#14）。
- スマホの縦の画面（E5：まず PC）。

### 13. テスト
- 右の欄と画面の部品は、Testing Library で「表示用データを渡すと、この文字が出る」「押すと、この Command を送る」を確かめる（テストだけの PR・コミット）。
- 3D の地図は、jsdom では描けないので、地図に渡すデータ（マスと建物の並び、色の表）の組み立てだけをテストする。見た目は、開発サーバで目で確かめる。
- CI に、`vite build` が通ることを足す。

## 楽しさへの効き方
- カジュアルな地図：駅を中心にした街に、自分の店が建ち、工事の足場が組まれ、店の前に人が集まる。数字が伸びるのが、絵でも見える。
- 効率化の快感：右の欄で、つまみを動かした向きと詰まりの一言を見ながら、すぐ直せる。
- 毎週の山場：「次の週へ」のたびに、大きな数字のカードで結果が出る。

## トレードオフ
- 3D は見た目が楽しいが、2D より作る手間がかかる。建物をコードで作るローポリゴンにして、手間をおさえる。
- 外のモデルのファイルを使わないので、見た目は素朴になる。代わりに、色・大きさ・飾りを数字で変えられる。

## もっともらしさのチェック
- 駅前はビルと石畳、商店街はれんが、住宅地は緑、郊外は駐車場、は日本の街の見た目の常識に沿う。

## 再現しないものへの配慮
- 実在の駅や街並み、実在のチェーンの店構え（看板、色の組み合わせ）を思わせる見た目にしない（`docs/game-design.md` 5.5）。
- 特定のゲームの見た目を写さない。

## 承認のときに決まったこと（2026-11-28、すべて提案どおり）
1. （決定：提案どおり）3D の道具を three.js ＋ react-three-fiber ＋ drei にしてよいか（1章）。
2. （決定：提案どおり）シミュレーションを、いまは画面と同じスレッドで動かす案（2章）でよいか。
3. （決定：提案どおり）app の ID のために、adapters に Command を作る関数を足す案（4章）でよいか。
4. （決定：提案どおり）画面の配置（6章）と、地図の見た目（7章）でよいか。
5. （決定：提案どおり）CI に `vite build` を足してよいか（13章）。
