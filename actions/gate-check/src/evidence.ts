import { dirname } from 'node:path';
import { GitRepo } from './git.js';
import { GitHubClient } from './github.js';
import { catalog } from './manifest.js';
import type { Check, Manifest } from './types.js';
import { verifyEvidence } from './verify.js';

/** Connects the verifier to the real repository and GitHub. */
export async function verifyFromCheckout(manifest: Manifest, manifestPath: string, env: NodeJS.ProcessEnv, token?: string): Promise<Check[]> {
  const repo = await GitRepo.open(dirname(manifestPath));
  const repository = env.GITHUB_REPOSITORY || (await repo.origin());
  if (!repository) throw new Error('this folder has no GitHub origin');
  const declared = new URL(manifest.metadata.repository);
  if (declared.hostname !== 'github.com' || declared.pathname.replace(/^\/|\/$/g, '').toLowerCase() !== repository.toLowerCase()) {
    throw new Error(`metadata.repository does not match ${repository}`);
  }
  const path = await repo.relative(manifestPath);
  if (!path) throw new Error(`${manifestPath} is not tracked by Git`);
  return verifyEvidence({ catalog, manifest, manifestPath: path, repository, repo, github: new GitHubClient(token, env.GITHUB_API_URL || undefined) });
}
