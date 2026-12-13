import * as core from '@actions/core';
import { verifyFromCheckout } from './evidence.js';
import { fsReadText, run } from './run.js';

const optional = (name: string): string | undefined => core.getInput(name) || undefined;

async function main(): Promise<void> {
  const apiKey = optional('api-key');
  if (apiKey) core.setSecret(apiKey);

  const inputs: Parameters<typeof run>[0] = {
    manifestPath: core.getInput('manifest', { required: true }),
    environment: core.getInput('environment', { required: true }),
    failOnNotReady: core.getBooleanInput('fail-on-not-ready'),
  };
  const apiUrl = optional('api-url');
  if (apiUrl) inputs.apiUrl = apiUrl;
  if (apiKey) inputs.apiKey = apiKey;
  if (process.env.GITHUB_SHA) inputs.commitSha = process.env.GITHUB_SHA;
  if (process.env.GITHUB_RUN_ID) {
    inputs.runUrl = `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`;
  }

  await run(inputs, {
    readText: fsReadText,
    info: (m) => core.info(m),
    warn: (m) => core.warning(m),
    fail: (m) => core.setFailed(m),
    setOutput: (n, v) => core.setOutput(n, v),
    verify: (manifest, path) => verifyFromCheckout(manifest, path, process.env, optional('github-token')),
    writeSummary: async (md) => {
      await core.summary.addRaw(md, true).write();
    },
  });
}

main().catch((err: unknown) => core.setFailed(err instanceof Error ? err.message : String(err)));
