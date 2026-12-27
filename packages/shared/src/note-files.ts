/** The parts of a box note's element that say where it's written; see ElementRef in request-schema.ts. */
interface Written {
  source: string;
  nearby?: { text: string; source: string }[];
}

/** 'src/A.tsx:42:9' -> 'src/A.tsx'. Null when the element had no label. */
export function fileOf(source: string): string | null {
  const match = /^(.+?):(\d+)(?::\d+)?$/.exec(source);
  return match && Number(match[2]) > 0 ? match[1] : null;
}

/** Every file behind these elements, once each: where they're used first, then the shared components they come from. */
export function filesBehind(elements: Written[]): string[] {
  const used = elements.map((e) => e.source);
  const shared = elements.flatMap((e) => (e.nearby ?? []).filter((n) => n.text !== 'Inside this').map((n) => n.source));
  return [...new Set([...used, ...shared].map(fileOf).filter((file) => file !== null))];
}
