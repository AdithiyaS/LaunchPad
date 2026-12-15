// Only what the wording test needs, so the board does not depend on Node's type definitions.
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
}
