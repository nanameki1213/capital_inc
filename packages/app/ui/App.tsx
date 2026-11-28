import type { ContentSource } from "@capital-inc/application";
import { useState } from "react";
import { createGame, type GameController } from "../game/controller";
import { GameScreen } from "./screens/GameScreen";
import { TitleScreen } from "./screens/TitleScreen";

/** タイトル → ゲーム → （倒産したら）タイトル（docs/design/app-screens.md 5章）。 */
export function App({
  content,
  newSeed,
}: {
  readonly content: ContentSource;
  readonly newSeed: () => number;
}) {
  const [game, setGame] = useState<GameController | null>(null);
  if (game === null) {
    return (
      <TitleScreen
        onStart={() => {
          setGame(createGame(content.load(), newSeed()));
        }}
      />
    );
  }
  return (
    <GameScreen
      game={game}
      onQuit={() => {
        setGame(null);
      }}
    />
  );
}
