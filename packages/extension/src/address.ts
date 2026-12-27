/** Set by build.mjs from NUDGE_URL: where this Nudge is hosted. Empty for local development. */
declare const NUDGE_URL: string;

export const DASHBOARD_URL = NUDGE_URL || 'http://localhost:5183';
/** A hosted dashboard passes /api on to the API, so both share one address and one sign-in. */
export const API_URL = NUDGE_URL ? `${NUDGE_URL}/api` : 'http://localhost:4000';
