/** How long the greeting stays up before Home opens. The letters leave just before this. */
export const WELCOME_MS = 2500;

/** Full-screen greeting after login: the name arrives letter by letter over drifting brand colours. */
export function Welcome({ name }: { name: string }) {
  const first = name.split(" ")[0];
  const letters = Array.from(new Intl.Segmenter().segment(first), (s) => s.segment);
  return (
    <div role="status" className="fixed inset-0 z-[100] flex animate-fade items-end overflow-hidden bg-[#520F30] px-6 pb-[16vh] sm:items-center sm:px-[8vw] sm:pb-0">
      <span aria-hidden className="blob blob-a" />
      <span aria-hidden className="blob blob-b" />
      <span aria-hidden className="blob blob-c" />
      <h1 aria-label={`Welcome ${first}`} className="welcome-out relative font-semibold leading-none tracking-[-0.05em]">
        <span aria-hidden className="welcome-line block text-white/70" style={{ fontSize: "clamp(40px, 7vw, 96px)" }}>
          Welcome
        </span>
        <span
          aria-hidden
          className="-mx-[0.08em] block overflow-hidden whitespace-nowrap px-[0.08em] pb-[0.22em] pt-[0.06em] text-white"
          style={{ fontSize: `min(${Math.floor(140 / Math.max(letters.length, 5))}vw, 230px)` }}
        >
          {letters.map((l, i) => (
            <span key={i} className="welcome-letter" style={{ animationDelay: `${0.35 + i * 0.08}s` }}>
              {l}
            </span>
          ))}
        </span>
      </h1>
    </div>
  );
}
