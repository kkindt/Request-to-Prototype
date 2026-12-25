import { createApp, type AppEnv } from './app.ts';
import { resetDemo } from './db.ts';

const app = createApp();

// Static assets are served by Workers static assets before this runs.
// Only /api/* reaches the Worker (see run_worker_first in wrangler.jsonc).
export default {
  fetch: app.fetch,
  /** The nightly reset (see triggers in wrangler.jsonc). Only a demo has DEMO_TODAY, so real data is never cleared. */
  async scheduled(_controller, env) {
    if (env.DEMO_TODAY) await resetDemo(env.DB);
  },
} satisfies ExportedHandler<AppEnv>;
