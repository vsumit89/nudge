import { realpathSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';
import { labelJsx } from './label.js';
import { currentCommit, findRepoRoot } from './repo.js';

export interface NudgeOptions {
  /** Default: on for `vite dev`, and for builds only when NUDGE=1 is set. Keep it off in production. */
  enabled?: boolean;
  /** The repo's root folder. Default: the nearest folder with .git, or else Vite's root. */
  repoRoot?: string;
  /** Also label where components are used, so one use can be changed without the others. Default: true. */
  components?: boolean;
}

/** Labels each element with the file and line it came from, for the Nudge extension. */
export default function nudge(options: NudgeOptions = {}): Plugin {
  let on = false;
  let root = '';
  let env = '';

  return {
    name: 'nudge-source',
    enforce: 'pre', // before React's plugin, while the code still has JSX and its own line numbers

    configResolved(config) {
      on = options.enabled ?? (config.command === 'serve' || process.env.NUDGE === '1');
      // Vite reports files by their real path, so a symlinked project folder has to be followed too.
      root = realpathSync(options.repoRoot ? resolve(config.root, options.repoRoot) : findRepoRoot(config.root));
      env = config.command === 'serve' ? 'local' : 'staging';
    },

    transform(code, id) {
      const [file] = id.split('?');
      if (!on || !/\.[jt]sx$/.test(file) || file.includes('/node_modules/')) return null;
      const path = relative(root, file).split(sep).join('/');
      if (path.startsWith('..')) return null; // from another repo, linked in
      try {
        return labelJsx(code, path, options.components);
      } catch (error) {
        this.warn(`Nudge couldn't label ${file}, so it was left as it is: ${(error as Error).message}`);
        return null;
      }
    },

    transformIndexHtml(html) {
      if (!on || html.includes('nudge-build-sha')) return;
      const sha = currentCommit(root);
      const meta = (name: string, content: string) => ({ tag: 'meta', attrs: { name, content }, injectTo: 'head' as const });
      return [...(sha ? [meta('nudge-build-sha', sha)] : []), meta('nudge-env', env)];
    },
  };
}
