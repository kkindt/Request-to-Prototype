import { createApp } from './app.ts';

// Static assets are served by Workers static assets before this runs.
// Only /api/* reaches the Worker (see run_worker_first in wrangler.jsonc).
export default createApp();
