/**
 * Local CLI: check a manifest before pushing.
 *   node actions/gate-check/dist/cli.js <path/to/launchpad.yaml> <testing|production>
 * Reads GITHUB_TOKEN or GH_TOKEN to check evidence in private repositories.
 * Set LAUNCHPAD_API_URL and LAUNCHPAD_API_KEY to publish the result to the Readiness Board.
 * Exit codes: 0 ready, 1 not ready, 2 usage or manifest error.
 */
import { verifyFromCheckout } from './evidence.js';
import { fsReadText, run } from './run.js';

const { env } = process;
const [manifestPath, environment] = process.argv.slice(2);
if (!manifestPath || !environment) {
  console.error('Usage: launchpad-check <launchpad.yaml> <testing|production>');
  process.exit(2);
}

let failed = false;
const result = await run(
  {
    manifestPath,
    environment,
    failOnNotReady: true,
    ...(env.LAUNCHPAD_API_URL && env.LAUNCHPAD_API_KEY ? { apiUrl: env.LAUNCHPAD_API_URL, apiKey: env.LAUNCHPAD_API_KEY } : {}),
  },
  {
    readText: fsReadText,
    info: (m) => console.log(m),
    warn: (m) => console.warn(`warning: ${m}`),
    fail: (m) => {
      failed = true;
      console.error(m);
    },
    setOutput: () => undefined,
    verify: (manifest, path) => verifyFromCheckout(manifest, path, env, env.GITHUB_TOKEN || env.GH_TOKEN),
    writeSummary: async (md) => {
      console.log(md);
    },
  },
);

process.exit(result === undefined ? 2 : failed ? 1 : 0);
