// 受け付けられなかった操作の理由を、画面に出す一言にする（docs/design/app-screens.md 4章）。
import type { CommandError } from "@capital-inc/application";
import { yenShort } from "./format";
import { TEXTS } from "./texts";

export function presentCommandError(error: CommandError): string {
  const t = TEXTS.commandErrors;
  switch (error.kind) {
    case "insufficientCash":
      return t.insufficientCash(yenShort(error.required - error.available));
    case "propertyUnavailable":
      return t.propertyUnavailable;
    case "storeNotOpen":
      return t.storeNotOpen;
    case "outOfRange":
      return t.outOfRange;
    case "noManager":
      return t.noManager;
    case "notFound":
      return t.notFound;
    case "bankrupt":
      return t.bankrupt;
  }
}
