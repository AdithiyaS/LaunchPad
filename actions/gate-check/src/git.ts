import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const SHA = /^[0-9a-f]{40}$/;

/** What the verifier needs to know about the code being released. Implemented with the git CLI. */
export interface Repo {
  /** True when a non-empty file (or a folder) exists in the commit being released. */
  hasPath(path: string): Promise<boolean>;
  /** Text of a file at a commit, or undefined when it does not exist there. */
  readAt(sha: string, path: string): Promise<string | undefined>;
  /** True when at least one file in the commit being released matches the globs. */
  matchesAny(globs: string[], exclude: string): Promise<boolean>;
  /** Files matching the globs that differ between a commit and the commit being released. */
  changedSince(sha: string, globs: string[], exclude: string): Promise<string[]>;
}

export class GitRepo implements Repo {
  constructor(private readonly cwd: string) {}

  static async open(folder: string): Promise<GitRepo> {
    const { stdout } = await exec('git', ['rev-parse', '--show-toplevel'], { cwd: folder });
    return new GitRepo(stdout.trim());
  }

  /** "owner/name" of the origin remote, if it is a GitHub repository. */
  async origin(): Promise<string | undefined> {
    const url = await this.git('remote', 'get-url', 'origin').catch(() => '');
    return repositoryName(url.trim());
  }

  /** A file's path from the repository root. */
  async relative(path: string): Promise<string> {
    return (await this.git('ls-files', '--full-name', '--', resolve(path))).trim().split('\n')[0] ?? '';
  }

  async hasPath(path: string): Promise<boolean> {
    try {
      const type = (await this.git('cat-file', '-t', `HEAD:${path}`)).trim();
      return type === 'tree' || Number(await this.git('cat-file', '-s', `HEAD:${path}`)) > 0;
    } catch {
      return false;
    }
  }

  async readAt(sha: string, path: string): Promise<string | undefined> {
    await this.ensureCommit(sha);
    return this.git('show', `${sha}:${path}`).catch(() => undefined);
  }

  async matchesAny(globs: string[], exclude: string): Promise<boolean> {
    return (await this.list(globs, exclude)).length > 0;
  }

  async changedSince(sha: string, globs: string[], exclude: string): Promise<string[]> {
    await this.ensureCommit(sha);
    // Compares the two snapshots directly, so it also works for squashed or rebased branches.
    const out = await this.git('diff', '--name-only', '--no-renames', '--no-ext-diff', '-z', sha, 'HEAD', '--', ...pathspec(globs, exclude));
    return out.split('\0').filter(Boolean);
  }

  /** Every path at HEAD that matches, found by diffing against the empty tree. */
  private async list(globs: string[], exclude: string): Promise<string[]> {
    const emptyTree = (await this.git('hash-object', '-t', 'tree', '/dev/null')).trim();
    const out = await this.git('diff', '--name-only', '--no-renames', '--no-ext-diff', '-z', emptyTree, 'HEAD', '--', ...pathspec(globs, exclude));
    return out.split('\0').filter(Boolean);
  }

  /** CI checkouts are often shallow, and squashed branches are never in the main history: fetch what is missing. */
  private async ensureCommit(sha: string): Promise<void> {
    if (!SHA.test(sha)) throw new Error('GitHub returned an invalid commit id');
    try {
      await this.git('cat-file', '-e', `${sha}^{commit}`);
    } catch {
      await this.git('fetch', '--quiet', '--no-tags', '--depth=1', 'origin', sha).catch(() => {
        throw new Error(`commit ${sha.slice(0, 7)} is not available to compare against`);
      });
    }
  }

  private async git(...args: string[]): Promise<string> {
    const { stdout } = await exec('git', args, {
      cwd: this.cwd,
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    return stdout;
  }
}

const pathspec = (globs: string[], exclude: string): string[] => [
  ...globs.map((g) => `:(top,glob)${g}`),
  `:(top,exclude,literal)${exclude}`,
];

export function repositoryName(url: string): string | undefined {
  return /^(?:https:\/\/(?:[^@/]+@)?github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(url)?.[1];
}
