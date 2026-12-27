import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';

// Where this Nudge is hosted, e.g. NUDGE_URL=https://nudge.example.com. Without it, the extension talks to localhost.
const url = (process.env.NUDGE_URL ?? '').replace(/\/+$/, '');
if (url && !URL.canParse(url)) throw new Error(`NUDGE_URL isn't a full address: ${url}`);
const define = { NUDGE_URL: JSON.stringify(url) };

const distDir = path.resolve('dist');
fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

// Copy static files
fs.copyFileSync('manifest.json', path.join(distDir, 'manifest.json'));
fs.copyFileSync('src/popup/index.html', path.join(distDir, 'popup.html'));
fs.copyFileSync('src/sidepanel/index.html', path.join(distDir, 'sidepanel.html'));
fs.copyFileSync('../shared/tokens/nudge.tokens.css', path.join(distDir, 'nudge.tokens.css'));

fs.copyFileSync('src/ui/pages.css', path.join(distDir, 'pages.css'));

// Fonts, under short names. All three are open source (SIL OFL).
const FONTS = {
  'sans-400': 'ibm-plex-sans-latin-400',
  'sans-500': 'ibm-plex-sans-latin-500',
  'sans-600': 'ibm-plex-sans-latin-600',
  'mono-400': 'ibm-plex-mono-latin-400',
  'mono-600': 'ibm-plex-mono-latin-600',
  'doto-900': 'doto-latin-900',
};
fs.mkdirSync(path.join(distDir, 'fonts'));
for (const [name, source] of Object.entries(FONTS)) {
  const from = path.join('../../node_modules/@fontsource', source.split('-latin-')[0], 'files', `${source}-normal.woff2`);
  fs.copyFileSync(from, path.join(distDir, 'fonts', `${name}.woff2`));
}

// Bundle content script (IIFE so Chrome MV3 content script executes cleanly)
await esbuild.build({
  entryPoints: ['src/content/index.ts'],
  bundle: true,
  define,
  format: 'iife',
  target: 'chrome120',
  loader: { '.css': 'text' },
  outfile: path.join(distDir, 'content.js'),
});

// Bundle service worker
await esbuild.build({
  entryPoints: ['src/background/index.ts'],
  bundle: true,
  define,
  format: 'esm',
  target: 'chrome120',
  outfile: path.join(distDir, 'background.js'),
});

// Bundle popup & sidepanel UIs
await esbuild.build({
  entryPoints: ['src/popup/main.tsx'],
  bundle: true,
  define,
  format: 'esm',
  target: 'chrome120',
  outfile: path.join(distDir, 'popup.js'),
});

await esbuild.build({
  entryPoints: ['src/sidepanel/main.tsx'],
  bundle: true,
  define,
  format: 'esm',
  target: 'chrome120',
  outfile: path.join(distDir, 'sidepanel.js'),
});

console.log(`Built Nudge extension to packages/extension/dist, for ${url || 'localhost'}`);
