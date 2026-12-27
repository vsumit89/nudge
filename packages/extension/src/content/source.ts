import { fileOf } from '@nudge/shared';

/** Everything the build labelled, through @nudge/source. */
export const MARKED = '[data-nudge-src], [data-nudge-use]';

export interface Place {
  /** 'src/billing/PlanCard.tsx:42:9' */
  source: string;
  /** The other places in the code this element comes from, closest first. */
  nearby: { text: string; source: string }[];
}

const MAX_NEARBY = 5; // as in request-schema.ts

/** The files around an element, from the inside out: one place for each file that isn't in `known`. */
function around(marked: Element, known: string[]): Place['nearby'] {
  const files = new Set(known.map(fileOf));
  const found: Place['nearby'] = [];
  for (let up = marked.parentElement?.closest(MARKED); up; up = up.parentElement?.closest(MARKED)) {
    // Where a component is used says more than its own file, so that comes first.
    for (const source of [up.getAttribute('data-nudge-use'), up.getAttribute('data-nudge-src')]) {
      if (!source || files.has(fileOf(source))) continue;
      files.add(fileOf(source));
      found.push({ text: 'Inside this', source });
    }
    if (found.length >= MAX_NEARBY) break;
  }
  return found;
}

/**
 * Where to change an element. One in a shared component has two places: where that
 * component is used, and the component's own file. `shared` asks for the second.
 */
export function placeOf(el: Element, shared = false): Place {
  const marked = el.closest(MARKED); // one without its own label belongs to the nearest labelled one
  if (!marked) return { source: `${el.tagName.toLowerCase()}:0`, nearby: [] };

  const use = marked.getAttribute('data-nudge-use');
  const written = marked.getAttribute('data-nudge-src');
  if (use && written) {
    const other = shared ? { text: 'Used here', source: use } : { text: 'The shared component', source: written };
    const nearby = [other, ...around(marked, [use, written])].slice(0, MAX_NEARBY);
    return { source: shared ? written : use, nearby };
  }

  const source = (use ?? written)!;
  return { source, nearby: around(marked, [source]).slice(0, MAX_NEARBY) };
}

export interface InnerElement extends Place {
  tag: string;
  text?: string;
}

const MAX_INSIDE = 20; // as in request-schema.ts
const MOSTLY = 0.8; // the share of an element a box has to cover; less, and the page's own layout counts too

/**
 * What a drawn box covers: the element in its middle, then every labelled element that's mostly inside.
 * The middle is often a shared table or card, while what people mean is written where its contents come from.
 * Call it when the box is drawn: its position is only right until the page scrolls.
 */
export function placesInside(box: { x: number; y: number; w: number; h: number }, middle: Element): InnerElement[] {
  const found = new Map<string, InnerElement>();
  const add = (el: Element) => {
    const place = placeOf(el);
    if (found.has(place.source)) return;
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    found.set(place.source, { ...place, tag: el.tagName.toLowerCase(), text: text || undefined });
  };
  add(middle);
  for (const el of document.querySelectorAll(MARKED)) {
    const r = el.getBoundingClientRect();
    const w = Math.min(r.right, box.x + box.w) - Math.max(r.left, box.x);
    const h = Math.min(r.bottom, box.y + box.h) - Math.max(r.top, box.y);
    if (w > 0 && h > 0 && w * h >= r.width * r.height * MOSTLY) add(el);
  }
  // One place for every file first, so a file with many elements can't push another one out.
  const seen = new Set<string | null>();
  const firsts: InnerElement[] = [];
  const rest: InnerElement[] = [];
  for (const place of found.values()) {
    const file = fileOf(place.source);
    (seen.has(file) ? rest : firsts).push(place);
    seen.add(file);
  }
  return [...firsts, ...rest].slice(0, MAX_INSIDE);
}

/** 'PlanCard.tsx:42', for small labels. */
export function shortSource(source: string): string {
  if (source.endsWith(':0')) return 'file unknown';
  return source.split('/').pop()!.replace(/(:\d+):\d+$/, '$1');
}
