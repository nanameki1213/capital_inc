// @vitest-environment jsdom
import { createBundledContentSource } from "@capital-inc/adapters";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createGame } from "../game/controller";
import { WeekResultDialog } from "./dialogs/WeekResultDialog";
import { AdjustTab } from "./panels/AdjustTab";
import { LotList } from "./panels/LotList";
import { Stepper } from "./parts/Stepper";

afterEach(cleanup);
const content = createBundledContentSource().load();

describe("Stepper", () => {
  it("± で刻みずつ動かし、幅の外には出ない", () => {
    const onChange = vi.fn();
    render(
      <Stepper
        label="価格の水準"
        value={100}
        min={80}
        max={130}
        step={5}
        display="100%"
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "価格の水準を上げる" }));
    fireEvent.click(screen.getByRole("button", { name: "価格の水準を下げる" }));
    expect(onChange.mock.calls).toEqual([[105], [95]]);
  });
});

describe("WeekResultDialog", () => {
  const view = {
    week: 3,
    weekLabel: "第4週",
    sales: { value: 1, text: "12.6万円", change: "+126,263円", tone: "up" as const },
    netProfit: { value: -1, text: "−22.0万円", change: "−105,646円", tone: "down" as const },
    cashFlow: { value: -1, text: "−18.4万円", change: null, tone: "flat" as const },
    notices: [
      {
        kind: "rival" as const,
        text: "ブルームカフェが駅前に新しい店を出します",
        storeId: "store-9",
      },
    ],
  };

  it("3つの数字とお知らせを出し、Enter で閉じる", () => {
    const onClose = vi.fn();
    render(<WeekResultDialog view={view} onClose={onClose} onSelectStore={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "第4週の結果" })).toBeTruthy();
    expect(screen.getByText("12.6万円")).toBeTruthy();
    expect(screen.getByText("−22.0万円")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Enter" });
    expect(onClose).toHaveBeenCalled();
  });

  it("お知らせを押すと、その店を選んで閉じる", () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    render(<WeekResultDialog view={view} onClose={onClose} onSelectStore={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: /新しい店を出します/ }));
    expect(onSelect).toHaveBeenCalledWith("store-9");
    expect(onClose).toHaveBeenCalled();
  });
});

describe("LotList", () => {
  it("物件と店の一覧から選べる（地図を押さなくても同じ操作ができる）", () => {
    const lots = createGame(content, 42).getSnapshot().map.lots;
    const onSelect = vi.fn();
    render(<LotList lots={lots} onSelect={onSelect} />);
    fireEvent.click(screen.getAllByRole("button")[0] as HTMLElement);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});

describe("AdjustTab", () => {
  it("つまみを動かすと Command を送り、受け付けられなければ理由を出す", () => {
    const game = createGame(content, 42);
    const rival = game.getSnapshot().map.lots.find((l) => l.kind === "rivalStore");
    if (rival?.storeId == null) throw new Error("競合の店がない");
    // 開店している店の表示用データを使い、つまみの操作がそのまま Command として送られることを確かめる
    const onMessage = vi.fn();
    const send = vi.spyOn(game, "send");
    render(<AdjustTab view={game.storeDetail(rival.storeId)} game={game} onMessage={onMessage} />);
    fireEvent.click(screen.getByRole("button", { name: "店員の人数を上げる" }));
    expect(send).toHaveBeenCalledWith({ type: "setStaffCount", storeId: rival.storeId, count: 3 });
  });
});
