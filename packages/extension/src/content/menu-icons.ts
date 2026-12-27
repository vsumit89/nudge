/** One drawing per group in the "/" menu. */
const PATHS = {
  token: '<path d="M12 3l8 9-8 9-8-9z"/>',
  Spacing: '<path d="M4 4v16M20 4v16"/><rect x="8" y="8" width="8" height="8"/>',
  Text: '<path d="M5 7V4h14v3M12 4v16M9 20h6"/>',
  Colour: '<path d="M12 3s7 7 7 11a7 7 0 0 1-14 0c0-4 7-11 7-11z"/>',
  Box: '<rect x="4" y="4" width="16" height="16"/>',
  Layout: '<rect x="4" y="4" width="16" height="16"/><path d="M4 10h16M11 10v10"/>',
  More: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>',
};

export type MenuIcon = keyof typeof PATHS;

export const menuIcon = (name: MenuIcon): string =>
  `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="square" aria-hidden="true">${PATHS[name]}</svg>`;
