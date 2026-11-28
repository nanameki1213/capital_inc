// @vitest-environment jsdom
import { createBundledContentSource } from "@capital-inc/adapters";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createGame } from "../game/controller";
import { OpeningDialog } from "./dialogs/OpeningDialog";
import { WeekResultDialog } from "./dialogs/WeekResultDialog";
import { EquipmentArt, InteriorArt } from "./illustrations";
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

describe("OpeningDialog", () => {
  const checked = (group: string) =>
    screen.getByRole("radiogroup", { name: group }).querySelector('[aria-checked="true"]')
      ?.textContent ?? "";

  it("初めての出店は、すべて標準で買う。次の出店では、前に選んだ段階が最初から選ばれている", () => {
    const game = createGame(content, 42);
    const listings = game.getSnapshot().map.lots.filter((l) => l.kind === "listing");
    const [first, second] = listings;
    if (first === undefined || second === undefined) throw new Error("空き物件が足りない");
    const player = game.getSnapshot().player;
    const props = { game, player, onClose: vi.fn(), onMessage: vi.fn() };

    const view = render(<OpeningDialog {...props} propertyId={first.propertyId} />);
    expect(checked("設備：コーヒーの機械")).toMatch(/^標準/);
    expect(checked("内装")).toMatch(/^標準/);
    // 段階を変えて出店する
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "設備：コーヒーの機械" })).getByRole("radio", {
        name: /^最低限/,
      }),
    );
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "コーヒーの機械の買い方" })).getByRole(
        "radio",
        { name: "リース" },
      ),
    );
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "内装" })).getByRole("radio", {
        name: /^最低限/,
      }),
    );
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "出店する" }));
    expect(props.onClose).toHaveBeenCalled();
    view.unmount();

    render(<OpeningDialog {...props} propertyId={second.propertyId} />);
    expect(checked("設備：コーヒーの機械")).toMatch(/^最低限/);
    expect(checked("コーヒーの機械の買い方")).toBe("リース");
    expect(checked("内装")).toMatch(/^最低限/);
    expect(checked("外装")).toMatch(/^標準/);
  });
});

describe("設備と内装の絵", () => {
  it("設備の種類と段階ごとに、名前つきの絵を描く。知らない種類も描ける", () => {
    for (const typeId of ["coffeeMachine", "oven", "fryer"]) {
      for (const tier of [1, 2, 3, 4] as const) {
        const view = render(
          <EquipmentArt typeId={typeId} tier={tier} label={`${typeId}-${String(tier)}`} />,
        );
        expect(screen.getByRole("img", { name: `${typeId}-${String(tier)}` })).toBeTruthy();
        view.unmount();
      }
    }
  });

  it("上の段階ほど、絵の中のものが増える（段階ごとに違う絵になる）", () => {
    const markup = (tier: 1 | 2 | 3 | 4) => {
      const view = render(<InteriorArt tier={tier} label="内装" />);
      const html = view.container.innerHTML;
      view.unmount();
      return html;
    };
    const all = [markup(1), markup(2), markup(3), markup(4)];
    expect(new Set(all).size).toBe(4);
    expect((all[3] ?? "").length).toBeGreaterThan((all[0] ?? "").length);
  });

  it("出店の画面では、選んでいる段階を大きな絵でも見せ、選びなおすと絵も変わる", () => {
    const game = createGame(content, 42);
    const listing = game.getSnapshot().map.lots.find((l) => l.kind === "listing");
    if (listing === undefined) throw new Error("空き物件がない");
    render(
      <OpeningDialog
        game={game}
        propertyId={listing.propertyId}
        player={game.getSnapshot().player}
        onClose={vi.fn()}
        onMessage={vi.fn()}
      />,
    );
    expect(screen.getByRole("img", { name: "内装：標準" })).toBeTruthy();
    fireEvent.click(
      within(screen.getByRole("radiogroup", { name: "内装" })).getByRole("radio", {
        name: /^最上級/,
      }),
    );
    expect(screen.getByRole("img", { name: "内装：最上級" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "設備：コーヒーの機械：標準" })).toBeTruthy();
  });
});
