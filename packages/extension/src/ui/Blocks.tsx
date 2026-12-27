/** Nudge's spinner: blocks that light up one after another. */
export function Blocks({ count = 4 }: { count?: number }) {
  return (
    <span className="wait" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} style={{ animationDelay: `${i * 0.12}s` }} />
      ))}
    </span>
  );
}
