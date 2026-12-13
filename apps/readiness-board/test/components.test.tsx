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
    const pen = screen.getByText('Penetration test complete').closest('tr');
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
