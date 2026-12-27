// Fonts can only be added to the page itself, not to our shadow root. They get names of our own, so a
// page that asks for IBM Plex or Doto keeps looking the way it did.
const FONTS: [family: string, file: string, weight: string][] = [
  ['Nudge Sans', 'sans-400', '400'],
  ['Nudge Sans', 'sans-500', '500'],
  ['Nudge Sans', 'sans-600', '600'],
  ['Nudge Mono', 'mono-400', '400'],
  ['Nudge Mono', 'mono-600', '600'],
  ['Nudge Dots', 'doto-900', '900'],
];

export const FONT_CSS = `
  --font-ui: 'Nudge Sans', system-ui, sans-serif;
  --font-code: 'Nudge Mono', ui-monospace, monospace;
  --font-display: 'Nudge Dots', 'Nudge Mono', monospace;
`;

let loaded = false;

/** Called when Nudge first opens, so pages where it stays closed load nothing. */
export function loadFonts(): void {
  if (loaded) return;
  loaded = true;
  if (!chrome.runtime?.id) return; // Nudge was updated after this page opened
  for (const [family, file, weight] of FONTS) {
    // As bytes, because a page's own rules can forbid font addresses. System fonts show if this fails.
    fetch(chrome.runtime.getURL(`fonts/${file}.woff2`))
      .then((res) => res.arrayBuffer())
      .then((bytes) => document.fonts.add(new FontFace(family, bytes, { weight })))
      .catch(() => {});
  }
}
