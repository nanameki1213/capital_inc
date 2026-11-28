// ポート（外部とのやり取りの窓口）。オーナー管理。設計：docs/design/contracts.md 9章（#39）。
// 実装は adapters に置く。
import type { Brand, GameState, MasterData, Week } from "@capital-inc/domain";

export type SaveSlotId = Brand<string, "SaveSlotId">;

export interface SaveSummary {
  readonly slot: SaveSlotId;
  readonly week: Week;
  /** 保存した実時間（ISO 8601）。app が付ける。 */
  readonly savedAt: string;
}

export interface SaveRepository {
  save(slot: SaveSlotId, state: GameState): Promise<void>;
  /** 古い版のデータもあるので unknown で受け、adapters が版の変換と検証をしてから GameState にする。 */
  load(slot: SaveSlotId): Promise<unknown>;
  list(): Promise<readonly SaveSummary[]>;
}

export interface ContentSource {
  /** 検証済みのマスターデータ。 */
  load(): MasterData;
}
