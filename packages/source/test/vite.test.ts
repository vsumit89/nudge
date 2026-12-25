import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { build, createServer, type InlineConfig } from 'vite';
import nudge, { type NudgeOptions } from '../src/vite.js';

// A repo with the app in a subfolder, as in a monorepo.
const repo = realpathSync(mkdtempSync(join(tmpdir(), 'nudge-source-'))); // macOS links its temp folder
const app = join(repo, 'apps/web');
mkdirSync(join(repo, '.git'));
mkdirSync(join(app, 'src'), { recursive: true });
writeFileSync(join(app, 'index.html'), '<html><head></head><body><script type="module" src="/src/main.jsx"></script></body></html>');
writeFileSync(join(app, 'src/main.jsx'), 'const h = (t, p) => ({ t, p });\nwindow.x = <main id="a" />;\n');
after(() => rmSync(repo, { recursive: true, force: true }));

const config = (options?: NudgeOptions): InlineConfig => ({
  root: app, configFile: false, logLevel: 'silent', esbuild: { jsxFactory: 'h' }, plugins: [nudge(options)], build: { write: false, minify: false },
});

async function built(options?: NudgeOptions): Promise<string> {
  const result = (await build(config(options))) as { output: { code?: string; source?: unknown }[] };
  return result.output.map((o) => o.code ?? String(o.source)).join('\n');
}

test('builds are clean unless asked', async () => {
  delete process.env.NUDGE;
  assert.doesNotMatch(await built(), /nudge/);
  process.env.NUDGE = '1';
  assert.match(await built(), /"data-nudge-src": "apps\/web\/src\/main\.jsx:2:12"/);
  assert.doesNotMatch(await built({ enabled: false }), /nudge/);
  delete process.env.NUDGE;
});

test('dev labels by default and adds the commit when it knows it', async () => {
  process.env.GITHUB_SHA = 'abc1234def';
  const server = await createServer({ ...config(), server: { middlewareMode: true, ws: false }, appType: 'custom' });
  try {
    assert.match((await server.transformRequest('/src/main.jsx'))!.code, /apps\/web\/src\/main\.jsx:2:12/);
    const html = await server.transformIndexHtml('/', '<html><head></head></html>');
    assert.match(html, /name="nudge-build-sha" content="abc1234def"/);
    assert.match(html, /name="nudge-env" content="local"/);
  } finally {
    delete process.env.GITHUB_SHA;
    await server.close();
  }
});
