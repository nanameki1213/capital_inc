import type {
  DepreciableAsset,
  EquipmentSlot,
  EquipmentTypeId,
  FormatDef,
  MasterData,
  Tier,
} from "../contracts";
import type { Yen } from "../shared/money";
import { valuesOf } from "../shared/record";
import type { Week } from "../shared/week";
import { ZERO_YEN } from "../shared/money";

/** 業態が使う設備の種類。メニューの区分が指す設備を、重ならないように並べる（#25）。 */
export function equipmentTypesOf(format: FormatDef): EquipmentTypeId[] {
  const ids = new Set<EquipmentTypeId>();
  for (const category of valuesOf(format.categories)) ids.add(category.equipmentTypeId);
  return [...ids].sort();
}

/** 買ったものを資産にする。減価償却は startsAt の週から（工事中は null）。 */
export function purchasedAsset(cost: Yen, startsAt: Week | null): DepreciableAsset {
  return { acquisitionCost: cost, depreciatedTotal: ZERO_YEN, depreciationStartsAt: startsAt };
}

/** 段階 tier の、1〜4 の添字（TierTable は 0 始まり）。 */
export function tierIndex(tier: Tier): 0 | 1 | 2 | 3 {
  return (tier - 1) as 0 | 1 | 2 | 3; // Tier は 1〜4 なので、1 を引けば 0〜3 になる
}

export function equipmentPrice(content: MasterData, typeId: EquipmentTypeId, tier: Tier): Yen {
  const def = content.equipmentTypes[typeId];
  if (def === undefined) throw new Error(`マスターデータに設備がない: ${typeId}`);
  return def.tiers[tierIndex(tier)].price;
}

/** すべての設備を同じ段階で買った状態にする（bot の最初の店に使う）。 */
export function purchasedEquipment(
  content: MasterData,
  format: FormatDef,
  tier: Tier,
  startsAt: Week | null,
): Record<EquipmentTypeId, EquipmentSlot> {
  const slots: Partial<Record<EquipmentTypeId, EquipmentSlot>> = {};
  for (const typeId of equipmentTypesOf(format)) {
    slots[typeId] = {
      tier,
      holding: {
        kind: "purchased",
        asset: purchasedAsset(equipmentPrice(content, typeId, tier), startsAt),
      },
    };
  }
  return slots as Record<EquipmentTypeId, EquipmentSlot>; // 業態のすべての種類を入れたので、欠けはない
}
