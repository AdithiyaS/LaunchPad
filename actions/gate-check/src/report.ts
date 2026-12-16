import { whatClears, whyBlocked } from './explain.js';
import type { Catalog, EvaluationResult, GateResult, Manifest } from './types.js';

const ICON: Record<GateResult['outcome'], string> = {
  satisfied: '✅',
  'not-applicable': '➖',
  unsatisfied: '⛔',
};

/** Renders a Markdown report for the GitHub job summary. Untrusted manifest text is escaped. */
export function renderMarkdown(manifest: Manifest, result: EvaluationResult, catalog: Catalog): string {
  const lines: string[] = [];
  const verdict = result.ready ? '✅ Ready' : '⛔ Not ready';
  lines.push(`## LaunchPad gate check: \`${esc(manifest.metadata.name)}\` → ${result.environment}`);
  lines.push('');
  lines.push(`**${verdict}** · ${count(result, 'satisfied')} satisfied · ${count(result, 'not-applicable')} not applicable · ${result.blocking.length} blocking`);
  lines.push('');

  const blockers = result.gates.filter((g) => g.outcome === 'unsatisfied');
  if (blockers.length > 0) {
    lines.push('### What blocks this release');
    for (const g of blockers) {
      const owner = g.owner ? ` (${esc(g.owner)})` : '';
      const note = g.notes ? ` Note: ${esc(g.notes)}` : '';
      lines.push(`1. **${esc(g.title)}**${owner}: ${esc(whyBlocked(g, result.errors) ?? '')}${note} _${whatClears(g.proof, g.status)}_`);
    }
    lines.push('');
  }

  if (result.errors.length > 0) {
    lines.push('### Manifest errors');
    for (const e of result.errors) lines.push(`- \`${e.code}\` ${esc(e.message)}`);
    lines.push('');
  }

  for (const category of catalog.categories) {
    const gates = result.gates.filter((g) => g.category === category.id);
    if (gates.length === 0) continue;
    lines.push(`### ${category.title}`);
    lines.push('| | Gate | Status | Owner | Evidence and what was checked |');
    lines.push('|---|---|---|---|---|');
    for (const g of gates) {
      const link = g.evidence && safeUrl(g.evidence) !== '#' ? `[link](${safeUrl(g.evidence)})` : esc(g.evidence ?? '');
      const proof = [link, esc(g.reason ?? ''), esc(g.check?.detail ?? ''), esc(g.notes ?? '')].filter(Boolean).join(' · ');
      lines.push(`| ${ICON[g.outcome]} | ${esc(g.title)} | ${g.status} | ${esc(g.owner ?? '')} | ${proof} |`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

function count(result: EvaluationResult, outcome: GateResult['outcome']): number {
  return result.gates.filter((g) => g.outcome === outcome).length;
}

/** Escapes characters that would break a Markdown table or inject markup. */
export function esc(value: string): string {
  return value.replace(/[\\|`*_<>[\]]/g, (c) => `\\${c}`).replace(/\r?\n/g, ' ');
}

/** Only http(s) links are rendered; anything else is neutralised. */
export function safeUrl(value: string): string {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString().replace(/\)/g, '%29') : '#';
  } catch {
    return '#';
  }
}
