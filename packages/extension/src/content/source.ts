/** Everything the build labelled, through @nudge/source. */
export const MARKED = '[data-nudge-src], [data-nudge-use]';

export interface Place {
  /** 'src/billing/PlanCard.tsx:42:9' */
  source: string;
  /** The other places in the code this element comes from. */
  nearby: { text: string; source: string }[];
}

const fileOf = (source: string) => source.split(':')[0];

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
    return shared
      ? { source: written, nearby: [{ text: 'Used here', source: use }] }
      : { source: use, nearby: [{ text: 'The shared component', source: written }] };
  }

  const source = (use ?? written)!;
  for (let up = marked.parentElement?.closest(MARKED); up; up = up.parentElement?.closest(MARKED)) {
    const outer = placeOf(up).source;
    if (fileOf(outer) !== fileOf(source)) return { source, nearby: [{ text: 'Inside this', source: outer }] };
  }
  return { source, nearby: [] };
}

/** 'PlanCard.tsx:42', for small labels. */
export function shortSource(source: string): string {
  if (source.endsWith(':0')) return 'file unknown';
  return source.split('/').pop()!.replace(/(:\d+):\d+$/, '$1');
}
