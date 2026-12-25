# @nudge/source

Labels each element with the file and line it came from, so Nudge knows what to change.

```ts
// vite.config.ts
import nudge from '@nudge/source/vite';

export default defineConfig({
  plugins: [nudge(), react()],
});
```

| Command | Labels |
| --- | --- |
| `vite` (dev) | Yes |
| `NUDGE=1 vite build` | Yes. Use this for staging. |
| `vite build` | No. Production stays clean. |

What it adds to the page:

- `data-nudge-src="src/ui/Button.tsx:9:10"`: where the element is written.
- `data-nudge-use="src/billing/PlanCard.tsx:14:9"`: where the component around it is used. It reaches the page only if the component passes its extra props on (`{...props}`).
- `<meta name="nudge-build-sha">`: the commit, when there is one.

File paths and line numbers are visible to anyone who can open a labelled build.

Options: `enabled`, `repoRoot` (default: the nearest folder with `.git`) and `components` (set to `false` to leave out `data-nudge-use`).
