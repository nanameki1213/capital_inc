import { useEffect } from "react";

/** 受け付けられなかった操作の一言を、右下に数秒出す（docs/design/app-screens.md 8章）。 */
export function Toast({
  message,
  onDone,
}: {
  readonly message: string | null;
  readonly onDone: () => void;
}) {
  useEffect(() => {
    if (message === null) return;
    const timer = setTimeout(onDone, 3000);
    return () => {
      clearTimeout(timer);
    };
  }, [message, onDone]);
  return message === null ? null : (
    <div className="toast" role="status">
      {message}
    </div>
  );
}
