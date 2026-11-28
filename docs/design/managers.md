# 店長（候補・選任・配置・解雇・給料・育ち方）

- 状態：承認済み（2026-11-28、オーナー）
- issue：#63（親エピック #3）
- 層：主 B（関係 A、C）
- フェーズ：1（店長のデータは all で持ちつづける）

前提の設計：`docs/design/staff-and-manager.md`（#17）、`docs/design/contracts.md`（#39）、`docs/decisions/2026-11-21-phase1-open-items.md`（D3〜D7）
関係する詳細設計：店の調整の操作（#61）、士気の動き（#62）、任せる（#64）
architecture 8.2 の「domain の詳細設計」です。application の Command の処理も、ここであわせて決めます。

---

## 背景
店長の候補が並び、プレイヤーが選び、店に置き、給料を決め、解雇する。店長は働くほど少しずつ育つ。決まっていることは次のとおり。
- 店長は1人ずつ、名前と能力（運営、接客の指導、人をまとめる力）を持つ（D4）。
- 店が開店した週から、候補が何人か並ぶ。候補は定期的に入れ替わる。評判の高い店・会社には、良い人が来やすい（#17）。
- 選ばなければ店長はいない（#17）。
- 給料は調整できる。幅は相場の80〜200%（D1、D6）。
- 解雇すると、その店の士気が下がる（D3）。
- フェーズ1では、自分から辞めることと、お金を払っての育成は入れない（D5、D7）。
- 店長は会社に雇われ、店に置かれる（#39 の 11章の10）。

## 参考文献
- G1（Coffee Inc 2：店長が日々の運営を引き受ける）
- G2（育った店長を新店に回す）

## 提案

### 1. 関数

```ts
// packages/domain/staff/managers.ts
export type ManagerError =
  | { readonly kind: "notFound"; readonly id: string }
  | { readonly kind: "bankrupt" }
  | { readonly kind: "storeNotOpen" }
  | { readonly kind: "outOfRange"; readonly field: "weeklySalary" };

export function appointManager(state: GameState, storeId: StoreId, candidateId: ManagerId, content: MasterData): ManagerResult;
export function assignManager(state: GameState, storeId: StoreId, managerId: ManagerId): ManagerResult;
export function dismissManager(state: GameState, managerId: ManagerId, content: MasterData): ManagerResult;
export function setManagerSalary(state: GameState, managerId: ManagerId, weeklySalary: Yen, content: MasterData): ManagerResult;

/** 候補を1人作る。 */
export function generateCandidate(input: { readonly id: ManagerId; readonly week: Week; readonly reputation: Score; readonly content: MasterData }, rng: RngState): Drawn<ManagerCandidate>;
/** 期限の来た候補を外し、足りない分を足す。開店している店がない会社には並べない。 */
export function refreshCandidates(state: GameState, ctx: TickContext): GameState;
/** 店に置かれている店長の経験を1週分増やし、能力を少し伸ばす。 */
export function growManagers(state: GameState, ctx: TickContext): GameState;

// packages/application/commands/managers.ts
// applyAppointManager、applyAssignManager、applyDismissManager、applySetManagerSalary
```

### 2. 候補

- 会社ごとに `candidateCount`（3人）並ぶ。開店している店が1つもない会社には並べない（#17 の「店が開店した週から」）。
- 期限 ＝ 並べた週 ＋ 3〜5週（`candidateLifetimeWeeks`）。期限が来た候補は外し、毎週足りない分を足す。
- 名前：`namePool` の姓と名を組み合わせる（架空）。
- 能力：3つとも `abilities` の幅（20〜80）から引いて、会社の評判で寄せる。
  ```
  能力 ＝ min(100, 引いた値 ＋ (会社の店の評判の平均 − 50) × reputationBonusPerPoint)
  ```
  初期案は `reputationBonusPerPoint` ＝ 0.2。評判80の会社なら +6、評判20なら −6。
- 希望の給料 ＝ 基本 ＋ 1点あたり × 能力の平均。1,000円単位に丸める。初期案は、基本50,000円・1点あたり500円。能力の平均が50なら週75,000円。
- 乱数は staffSystem の `ctx.rng` から引く。

### 3. 操作

| 操作 | チェック | 変わるもの | 出す出来事 |
|---|---|---|---|
| 選任（候補から） | 店がある・開店している、候補がその店の会社にいる、倒産していない | 候補を店長にする。給料と相場 ＝ 希望の給料、`hiredAt` ＝ 今の週、経験0週。候補の一覧から外す。店に置く | `managerAppointed` |
| 配置（雇っている店長を別の店へ） | 店と店長が同じ会社、店が開店している | 店長を新しい店に置く。前の店からは外す | `managerAppointed` |
| 解雇 | 店長がいる、倒産していない | 店長を消す。置かれていた店の士気が下がる（#62 4章）。その店長への `Delegation` を消す | `managerDismissed` |
| 給料 | 相場 × 0.8 〜 × 2.0 の整数の円 | 店長の `weeklySalary` | `managerSalaryChanged` |

- **店長がいる店に選任・配置したとき：** いまの店長は解雇せず、どの店にも置かれていない状態にする。
- 店長が店を離れたら（配置・解雇）、その店の `Delegation` を消す（任せる相手がいなくなるため）。

### 4. 育ち方

- 開店している店に置かれている店長は、毎週、経験が1週増え、3つの能力が `growthPerWeek`（0.2）ずつ伸びる。100が上限。40週で +8。
- どの店にも置かれていない店長は育たない。

### 5. どの店にも置かれていない店長の給料

- 店舗損益計算書には載らない（店に置かれていないため）。会社の現金から払い、CF の出ていく現金に入れる（finance の `settleWeek` で扱う）。
- フェーズ1では、閉店や配置換えのあいだに起きる。

### 6. マスターデータ
- `managers` の値（#45 では仮だったもの）を、この設計の初期案にする：候補3人、期限3〜5週、能力20〜80、給料は基本50,000円 ＋ 1点500円、育ち方0.2。
- `managers.reputationBonusPerPoint`：0.2 を足す。
- `namePool` は、姓と名を20ずつ程度用意する（架空の、よくある名前）。

## 楽しさへの効き方
- 選択肢が増える快感：顔の見える候補から、能力と給料を見比べて選ぶ。
- 数値が伸びる快感：長く働いた店長が育つ。育った店長を2店舗目に回せる。

## トレードオフ
- 能力の高い店長：よく働くが、給料が高い。
- 店長を置く：さばける数・接客・士気が良くなるが、給料がかかる。
- 解雇：給料はすぐ減るが、店の士気が下がる。

## もっともらしさのチェック
- 評判の良い会社には良い人が来やすい、腕の良い人ほど給料が高い、働くほど育つ、は常識に沿う。

## 再現しないものへの配慮
- 名前はすべて架空。実在の人物を思わせる組み合わせにしない。
- 解雇の演出はしない（#17）。

## 承認のときに決まったこと（2026-11-28、すべて提案どおり）
1. （決定：提案どおり）店長がいる店に別の店長を選任・配置したとき、いまの店長を「どの店にも置かれていない」状態にする案でよいか。
2. （決定：提案どおり）どの店にも置かれていない店長の給料を、会社の現金から払う案でよいか（5章）。
3. （決定：提案どおり）候補の能力を、会社の店の評判の平均で寄せる案（2章）でよいか。
