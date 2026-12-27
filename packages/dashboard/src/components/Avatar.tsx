export function Avatar({ name, url }: { name: string; url: string | null }) {
  if (url) {
    // Google's image host rejects requests that carry a referrer.
    return <img src={url} alt="" referrerPolicy="no-referrer" className="h-8 w-8 flex-none rounded-full" />;
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-8 w-8 flex-none items-center justify-center rounded-full bg-violet-tint font-mono text-xs font-semibold text-violet-soft"
    >
      {name[0]?.toUpperCase()}
    </span>
  );
}
