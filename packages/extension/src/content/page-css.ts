/** What the page itself already uses, so the editor can suggest it. */

/** Every class the page knows, with how many elements have it right now. */
export function pageClasses(): Map<string, number> {
  const found = new Map<string, number>();
  const read = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSStyleRule) {
        for (const [, name] of rule.selectorText.matchAll(/\.((?:\\.|[\w-])+)/g)) found.set(name.replace(/\\(.)/g, '$1'), 0);
      }
      if ('cssRules' in rule) read(rule.cssRules as CSSRuleList);
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      read(sheet.cssRules);
    } catch {
      // A stylesheet from another site: the browser won't let us read it.
    }
  }
  for (const el of Array.from(document.querySelectorAll('[class]'))) {
    for (const name of Array.from(el.classList)) found.set(name, (found.get(name) ?? 0) + 1);
  }
  return new Map([...found].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
}

/** The colours seen most on the page. */
export function pageColors(limit = 8): string[] {
  const seen = new Map<string, number>();
  for (const el of Array.from(document.body.querySelectorAll('*')).slice(0, 400)) {
    const cs = getComputedStyle(el);
    for (const color of [cs.color, cs.backgroundColor, cs.borderTopWidth === '0px' ? '' : cs.borderTopColor]) {
      if (color && !/, 0\)$/.test(color)) seen.set(color, (seen.get(color) ?? 0) + 1);
    }
  }
  return [...seen].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([color]) => toHex(color));
}

/** rgb() as #rrggbb, which is easier to read and all <input type="color"> takes. Anything else is unchanged. */
export function toHex(color: string): string {
  const m = color.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
  return m ? `#${m.slice(1).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}` : color;
}
