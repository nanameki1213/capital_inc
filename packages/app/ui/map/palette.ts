// 地図の色の表（docs/design/app-screens.md 7章）。会社の色は、CSS の変数にもここから入れる（1か所で決める）。

export const GROUND_COLORS: Readonly<Record<string, string>> = {
  station: "#dcd8d0", // 駅前：明るい灰色の石畳
  shoppingStreet: "#d39a78", // 商店街：赤茶のれんが
  residential: "#d3e8c4", // 住宅地：うすい緑
  suburban: "#c4c8cc", // 郊外：駐車場の灰色
  road: "#6f7276", // 大通り：濃い灰色
  empty: "#a8d690", // 畑・空き地：緑
  landmark: "#dcd8d0",
};

export const COMPANY_COLORS: Readonly<Record<string, string>> = {
  player: "#2bb3a3",
  rival1: "#f39a4b",
  rival2: "#a07ad6",
  rival3: "#e8c547",
};

export const FALLBACK_COMPANY_COLOR = "#9a948b";
export const WALL_COLOR = "#fbf6ee";
export const CLOSED_COLOR = "#a9a39a";
export const SCAFFOLD_COLOR = "#e0b25b";

/** CSS の変数（--accent、--rival1 など）に、会社の色を入れる。 */
export function applyCssColors(root: HTMLElement): void {
  root.style.setProperty("--accent", COMPANY_COLORS.player ?? FALLBACK_COMPANY_COLOR);
  for (const key of ["rival1", "rival2", "rival3"]) {
    root.style.setProperty(`--${key}`, COMPANY_COLORS[key] ?? FALLBACK_COMPANY_COLOR);
  }
}
