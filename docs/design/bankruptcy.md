# 倒産（猶予4週と倒産の判定）

- 状態：承認済み（2026-11-28、オーナー）
- issue：#76（親エピック #3）
- 層：主 A（関係 B、C）
- フェーズ：1（猶予と倒産の形は all で使う）

前提の設計：`docs/design/contracts.md`（#39 の Solvency）、`docs/design/store-construction.md`（#47 の settleWeek）、`docs/design/store-closing.md`（#73）、`docs/design/bots.md`（#74）、`docs/decisions/2026-11-21-phase1-open-items.md`（E13）
関係する詳細設計：バランス（#75）
architecture 8.2 の「domain の詳細設計」です。

---

## 背景
いまは現金がマイナスになっても何も起きない。決まっていることは次のとおり。
- フェーズ1でも倒産はありうる。現金がマイナスになったら警告を出し、4週の猶予のあいだに閉店や設備の売却で立て直せる。4週たってもマイナスのままなら、倒産でゲームが終わる（E13）。
- 倒産した会社は、出店・調整・店長などの操作ができない（#46、#61、#63、#73 で決定済みのチェック）。
- 倒産につながる大きなリスクは、プレイヤー自身の攻めの判断にだけ載せる（overview 5.2）。

## 参考文献
- G1（Coffee Inc 2：倒産前の猶予期間と警告）

## 提案

### 1. 関数

```ts
// packages/domain/finance/solvency.ts
/** 週の終わりの現金から、会社の状態を1週分進める。 */
export function nextSolvency(solvency: Solvency, cash: Yen, week: Week, graceWeeks: number): { readonly solvency: Solvency; readonly event?: GameEvent["type"] };

/** settleWeek のあとに呼び、会社ごとに猶予と倒産を判定する。financeSystem の最後で呼ぶ。 */
export function updateSolvency(state: GameState, ctx: TickContext): SystemOutput;

// packages/domain/store/closing.ts（#73 に足す）
/** 倒産した会社の、開店している店と工事中の店を、その週に閉める。closeOutStores の前に呼ぶ。 */
export function closeBankruptStores(state: GameState, ctx: TickContext): SystemOutput;
```

### 2. 状態の動き（週の計算の最後、現金が決まったあと）

| いまの状態 | 週の終わりの現金 | 次の状態 | 出す出来事 |
|---|---|---|---|
| ふつう（`solvent`） | マイナス | 猶予（`grace`、since ＝ その週、deadline ＝ その週 ＋ 4） | `cashWentNegative`（deadline つき） |
| ふつう | 0以上 | ふつう | — |
| 猶予 | 0以上 | ふつう | `solvencyRecovered` |
| 猶予 | マイナスで、その週 < deadline | 猶予のまま | — |
| 猶予 | マイナスで、その週 ≥ deadline | 倒産（`bankrupt`、at ＝ その週） | `companyBankrupt` |
| 倒産 | どちらでも | 倒産のまま | — |

- 例：週10の終わりに現金がマイナスになると、猶予に入る（deadline は週14）。週11〜14の4週のうちに0以上に戻れば立て直せる。週14の終わりにまだマイナスなら倒産。
- 猶予のあいだも、ふつうに操作できる（閉店、価格、人数、店長の解雇など）。

### 3. 倒産したあと

- **プレイヤーの会社：** ゲームが終わる。domain は状態を `bankrupt` にするだけ。「ゲームが終わった」ことは、画面（app）が会社の状態を見て表示する。
- **bot の会社：** 倒産した週の次の週の始めに、開店している店と工事中の店をすべて閉める（`closeBankruptStores`）。閉店の計算（違約金、帳簿の残り、設備の売却：#73）は、ふつうの閉店と同じ。bot はそれ以上何もしない（#74 の `planBotActions` は、倒産した会社を飛ばす）。
- プレイヤーの会社も、同じく店を閉める（ゲームが終わったあとの状態をそろえるため）。
- `closeBankruptStores` は、閉店の Command（#73）を通さない。#73 の `closeStore` は倒産した会社を受け付けないため。店の状態を `closed` にし、店長を外す処理は `closeStore` と同じものを使う。

### 4. 警告
- `cashWentNegative` の出来事に deadline が入っているので、画面は「あと何週で倒産するか」を見せられる。
- 「お金が尽きるまでの見通し」（overview 5.3 の1）は、表示用データ（adapters の presenters）で、直近の CF から計算する。この設計には含めない。

### 5. 計算の順番の中での位置
- 6番目（お金）の中で、`settleWeek`（#47）のあとに `updateSolvency` を呼ぶ。
- 3番目（売上と費用）の最初に `closeBankruptStores` を呼ぶ（工事の進み方の前）。そのあと、いまの `closeOutStores` がその週の閉店として計算する。
- 計算の順番そのもの（architecture 5.2 の6つ）は変えない。

## 楽しさへの効き方
- 倒産があることで、攻めの出店に重みが出る。
- 猶予の4週が「どの店を閉めるか、何を削るか」を考える山場になる。

## トレードオフ
- 猶予を長くすると立て直しやすいが、緊張感が薄くなる。短くすると、気づいたときには手遅れになりやすい（4週は E13 で決定済み）。

## もっともらしさのチェック
- お金が尽きても、すぐには潰れず、しばらくのあいだに立て直す機会がある。立て直せなければ潰れる。常識に沿う。

## 再現しないものへの配慮
- 倒産の演出を、後味の悪いものにしない。数字と短い一言で伝え、振り返り（どの判断から傾いたか：overview 5.3 の3）は、画面の設計で扱う。
- 借入（#26）は、最初の実装に入れないので、立て直しの手段は閉店・人数・価格・店長の解雇になる。

## 承認のときに決まったこと（2026-11-28、すべて提案どおり）
1. （決定：提案どおり）倒産したプレイヤーの会社の店も、bot と同じく閉める案でよいか（3章）。
2. （決定：提案どおり）猶予のあいだに出店できるか。案：できる（お金が足りれば：#46 のチェックのまま）。現金がマイナスのあいだは、前金と工事代を払えないので、実際には出せない。
