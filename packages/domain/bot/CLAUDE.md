# packages/domain/bot

競合 bot の判断。設計：`docs/design/bots.md`（#74）、`docs/design/competitor-bots.md`（#19）。

- `planBotActions` は、bot の会社ごとの「したいこと」（`BotAction`）の一覧を返すだけで、状態は変えない。
- 1ティックの1番目に、application の `simulation/bots.ts`（`runBots`）が呼び、Command として通す。プレイヤーと同じチェックを通るので、bot だけずるい動きにならない。

## 触ってはいけないもの
- ほかの機能フォルダを import しない。使ってよいのは `../contracts` と `../shared` だけ。
- `contracts/` を書き換えない（オーナー管理）。
- 純粋関数だけ。I/O、実時間、`Math.random()`、非同期処理を使わない。引数の状態を書き換えない。
- プレイヤーを狙い撃ちにする判断を入れない（#19）。
