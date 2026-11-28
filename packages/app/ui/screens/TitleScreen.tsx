import { UI } from "../texts";

export function TitleScreen({ onStart }: { readonly onStart: () => void }) {
  return (
    <main className="title">
      <div>
        <h1>{UI.title}</h1>
        <p className="muted">{UI.subtitle}</p>
        <button className="primary next-week" onClick={onStart}>
          {UI.start}
        </button>
      </div>
    </main>
  );
}
