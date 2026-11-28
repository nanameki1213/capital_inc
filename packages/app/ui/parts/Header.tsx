import type { HeaderView } from "@capital-inc/adapters";

export function Header({ view }: { readonly view: HeaderView }) {
  return (
    <header className="header">
      <strong>{view.weekLabel}</strong>
      <span>{view.companyName}</span>
      <span>現金 {view.cash}</span>
      <span>店 {view.storeCount}</span>
      {view.warning === null ? null : (
        <span className="warning" role="alert">
          {view.warning.text}
        </span>
      )}
    </header>
  );
}
