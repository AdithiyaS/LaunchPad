import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AppDetailView } from '../src/components/AppDetailView';
import { AppList } from '../src/components/AppList';
import { catalog, detail, summaries } from './fixtures';

describe('AppList', () => {
  it('explains what to do when nothing is onboarded', () => {
    render(<AppList apps={[]} onSelect={() => undefined} />);
    expect(screen.getByRole('heading', { name: /no apps onboarded/i })).toBeInTheDocument();
  });

  it('shows readiness per environment and reports selection', async () => {
    const onSelect = vi.fn();
    render(<AppList apps={summaries} selected="readiness-board" onSelect={onSelect} />);

    const api = screen.getByRole('button', { name: /readiness-api/ });
    expect(within(api).getByText('7 blocking')).toBeInTheDocument();
    expect(within(api).getByText('15/22 gates')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /readiness-board/ })).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(api);
    expect(onSelect).toHaveBeenCalledWith('readiness-api');
  });
});

describe('AppDetailView', () => {
  it('starts on the first environment and shows the verdict', () => {
    render(<AppDetailView app={detail} catalog={catalog} />);
    expect(screen.getByText('Ready for testing.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'evidence' })).toHaveAttribute('href', 'https://example.com/intake');
  });

  it('switches environments and lists blocking gates, errors and n/a reasons', async () => {
    render(<AppDetailView app={detail} catalog={catalog} />);
    await userEvent.click(screen.getByRole('tab', { name: /production/ }));

    expect(screen.getByText(/Not ready for production/)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('LP004');
    const pen = document.getElementById('gate-pen-test');
    expect(pen).not.toBeNull();
    expect(within(pen as HTMLElement).getByText('Reopened')).toBeInTheDocument();
    expect(within(pen as HTMLElement).getByText(/login\.ts changed since this was proven/)).toBeInTheDocument();
    expect(screen.getByText('Applies only to public apps.')).toBeInTheDocument();
  });

  it('never renders unsafe evidence links', async () => {
    render(<AppDetailView app={detail} catalog={catalog} />);
    await userEvent.click(screen.getByRole('tab', { name: /production/ }));
    const scope = screen.getByText('Scope and ownership recorded').closest('tr') as HTMLElement;
    expect(within(scope).queryByRole('link')).toBeNull();
  });

  it('links the pipeline run and short commit', () => {
    render(<AppDetailView app={detail} catalog={catalog} />);
    expect(screen.getByRole('link', { name: 'pipeline run' })).toHaveAttribute('href', detail.runUrl);
    expect(screen.getByText('0123abc')).toBeInTheDocument();
  });
});

describe('AppDetailView explains itself', () => {
  async function production() {
    render(<AppDetailView app={detail} catalog={catalog} />);
    await userEvent.click(screen.getByRole('tab', { name: /production/ }));
    return screen.getByRole('region', { name: /What blocks production/ });
  }

  it('lists what blocks first, with the reason, owner, note and what would clear it', async () => {
    const blockers = await production();
    const items = within(blockers).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(blockers).toHaveTextContent('What blocks production (2)');
    expect(items[0]).toHaveTextContent('Penetration test complete · security-team');
    expect(items[0]).toHaveTextContent('src/auth/login.ts changed since this was proven at abc1234.');
    expect(items[0]).toHaveTextContent('Note: Retest booked for Friday.');
    expect(items[0]).toHaveTextContent('approver who did not write the change');
    expect(within(items[0] as HTMLElement).getByRole('link', { name: 'Penetration test complete' })).toHaveAttribute('href', '#gate-pen-test');
  });

  it('prefers a manifest error as the reason', async () => {
    const app = structuredClone(detail);
    const prod = app.evaluations[1]!;
    prod.errors = [{ code: 'LP006', gateId: 'repo-access', message: 'Evidence must be a link.' }];
    render(<AppDetailView app={app} catalog={catalog} />);
    await userEvent.click(screen.getByRole('tab', { name: /production/ }));
    expect(screen.getByRole('region', { name: /What blocks/ })).toHaveTextContent('Evidence must be a link.');
  });

  it('names a checked file path once', async () => {
    const app = structuredClone(detail);
    app.evaluations[0]!.gates[0]!.evidence = 'apps/x/launchpad.yaml';
    render(<AppDetailView app={app} catalog={catalog} />);
    expect(within(document.getElementById('gate-app-scope') as HTMLElement).queryByText('apps/x/launchpad.yaml')).toBeNull();
    expect(screen.getByText('apps/x exists in this release.')).toBeInTheDocument();
  });

  it('says how each result is known, in plain words', async () => {
    render(<AppDetailView app={detail} catalog={catalog} />);
    expect(within(document.getElementById('gate-app-scope') as HTMLElement).getByText('Verified')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /production/ }));
    expect(within(document.getElementById('gate-repo-access') as HTMLElement).getByText('Not checked')).toBeInTheDocument();
    expect(within(document.getElementById('gate-exposure-review') as HTMLElement).getByText('Not applicable')).toBeInTheDocument();
  });

  it('explains every gate and has a legend', async () => {
    await production();
    expect(screen.getByText('A security tester tried to break in.')).toBeInTheDocument();
    expect(screen.getByText('How to read this')).toBeInTheDocument();
    expect(screen.getByText(/files it depends on changed afterwards/)).toBeInTheDocument();
  });

  it('shows no blocker list when ready', () => {
    render(<AppDetailView app={detail} catalog={catalog} />);
    expect(screen.queryByRole('region', { name: /What blocks/ })).toBeNull();
  });

  it('still works with an older API that sends no gate summaries', () => {
    render(<AppDetailView app={detail} catalog={{ version: 1, categories: catalog.categories }} />);
    expect(screen.getByText('Scope and ownership recorded')).toBeInTheDocument();
  });
});
