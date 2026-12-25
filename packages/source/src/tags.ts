/**
 * Elements a browser knows. Anything else in lower case belongs to another
 * renderer (react-three-fiber's <mesh>, say), which may crash on unknown props.
 */
export const BROWSER_TAGS = new Set(
  `a abbr address area article aside audio b bdi bdo big blockquote body br button canvas caption cite code col colgroup
  data datalist dd del details dfn dialog div dl dt em embed fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6
  header hgroup hr html i iframe img input ins kbd label legend li main map mark menu meter nav object ol optgroup
  option output p picture pre progress q rp rt ruby s samp search section select small span strong sub summary sup svg
  table tbody td template textarea tfoot th thead time tr u ul var video wbr
  circle clipPath defs ellipse foreignObject g image linearGradient marker mask path pattern polygon polyline
  radialGradient rect stop symbol text textPath tspan use`.split(/\s+/)
);

/** React's own wrappers: they render no element and some warn about extra props. */
export const WRAPPERS = /^(Fragment|StrictMode|Suspense|SuspenseList|Profiler|Activity|ViewTransition)$|(Provider|Consumer|Context)$/;
