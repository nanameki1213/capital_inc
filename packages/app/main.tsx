// 全体の組み立て（architecture 5.4）。マスターデータを読み込み、画面を出す。
import { createBundledContentSource } from "@capital-inc/adapters";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./ui/App";
import { applyCssColors } from "./ui/map/palette";
import "./styles/app.css";

const root = document.getElementById("root");
if (root === null) throw new Error("#root がない");
applyCssColors(document.documentElement);

// シードは実時間から作る（実時間を使えるのは app だけ：coding-rules 4章）
const newSeed = () => Date.now() % 2_147_483_647;

createRoot(root).render(
  <StrictMode>
    <App content={createBundledContentSource()} newSeed={newSeed} />
  </StrictMode>,
);
