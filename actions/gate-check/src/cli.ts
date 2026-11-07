/**
 * Local CLI: check a manifest before pushing.
 *   node actions/gate-check/dist/cli.js <path/to/launchpad.yaml> <testing|production>
 * Exit codes: 0 ready, 1 not ready, 2 usage or manifest error.
 */
import { fsReadText, run } from './run.js';

const [manifestPath, environment] = process.argv.slice(2);
if (!manifestPath || !environment) {
  console.error('Usage: launchpad-check <launchpad.yaml> <testing|production>');
  process.exit(2);
}

let failed = false;
const result = await run(
  { manifestPath, environment, failOnNotReady: true },
  {
    readText: fsReadText,
    info: (m) => console.log(m),
    warn: (m) => console.warn(`warning: ${m}`),
    fail: (m) => {
      failed = true;
      console.error(m);
    },
    setOutput: () => undefined,
    writeSummary: async (md) => {
      console.log(md);
    },
  },
);

process.exit(result === undefined ? 2 : failed ? 1 : 0);
