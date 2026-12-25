import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';

const distDir = path.resolve('dist');
fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

// Copy static files
fs.copyFileSync('manifest.json', path.join(distDir, 'manifest.json'));
fs.copyFileSync('src/popup/index.html', path.join(distDir, 'popup.html'));
fs.copyFileSync('src/sidepanel/index.html', path.join(distDir, 'sidepanel.html'));
fs.copyFileSync('../shared/tokens/nudge.tokens.css', path.join(distDir, 'nudge.tokens.css'));

// Bundle content script (IIFE so Chrome MV3 content script executes cleanly)
await esbuild.build({
  entryPoints: ['src/content/index.ts'],
  bundle: true,
  format: 'iife',
  target: 'chrome120',
  outfile: path.join(distDir, 'content.js'),
});

// Bundle service worker
await esbuild.build({
  entryPoints: ['src/background/index.ts'],
  bundle: true,
  format: 'esm',
  target: 'chrome120',
  outfile: path.join(distDir, 'background.js'),
});

// Bundle popup & sidepanel UIs
await esbuild.build({
  entryPoints: ['src/popup/main.tsx'],
  bundle: true,
  format: 'esm',
  target: 'chrome120',
  outfile: path.join(distDir, 'popup.js'),
});

await esbuild.build({
  entryPoints: ['src/sidepanel/main.tsx'],
  bundle: true,
  format: 'esm',
  target: 'chrome120',
  outfile: path.join(distDir, 'sidepanel.js'),
});

console.log('Built Nudge extension to packages/extension/dist');
