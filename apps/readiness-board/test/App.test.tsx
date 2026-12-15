import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { catalog, detail, mockFetch, summaries } from './fixtures';

describe('App', () => {
  const board = { ...detail, name: 'readiness-board' };
  const routes = { '/api/v1/apps': summaries, '/api/v1/catalog': catalog, '/api/v1/apps/readiness-api': detail, '/api/v1/apps/readiness-board': board };

  beforeEach(() => window.history.replaceState(null, '', '/'));

  it('opens on the first app, so there is something to see straight away', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(routes));
    render(<App />);

    expect(screen.getByText('Loading apps…')).toBeInTheDocument();
    expect(await screen.findByText('1 of 2 apps ready everywhere')).toBeInTheDocument();
    const panel = screen.getByRole('region', { name: 'Application detail' });
    expect(await within(panel).findByRole('heading', { name: 'readiness-api' })).toBeInTheDocument();
    expect(within(panel).getByText('Ready for testing.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /readiness-api/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('opens the app named in the link, and puts the selection in the link', async () => {
    window.history.replaceState(null, '', '/#app=readiness-board');
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(routes));
    render(<App />);
    const panel = screen.getByRole('region', { name: 'Application detail' });
    expect(await within(panel).findByRole('heading', { name: 'readiness-board' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /readiness-api/ }));
    expect(await within(panel).findByRole('heading', { name: 'readiness-api' })).toBeInTheDocument();
    expect(window.location.hash).toBe('#app=readiness-api');
  });

  it.each(['#app=does-not-exist', '#app=%E0%A4%A', '#app=readiness-api&x=<script>'])('falls back to the first app for a bad link (%s)', async (hash) => {
    window.history.replaceState(null, '', `/${hash}`);
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(routes));
    render(<App />);
    const panel = screen.getByRole('region', { name: 'Application detail' });
    expect(await within(panel).findByRole('heading', { name: 'readiness-api' })).toBeInTheDocument();
  });

  it('shows an error with a working retry', async () => {
    let calls = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      mockFetch({
        '/api/v1/apps': () => (++calls === 1 ? new Response('down', { status: 503 }) : Response.json(summaries)),
        '/api/v1/catalog': catalog,
        '/api/v1/apps/readiness-api': detail,
      }),
    );
    render(<App />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Request failed (503)');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('1 of 2 apps ready everywhere')).toBeInTheDocument();
  });

  it('reports detail failures without losing the list', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch({ '/api/v1/apps': summaries, '/api/v1/catalog': catalog, '/api/v1/apps/readiness-api': detail }));
    render(<App />);
    await userEvent.click(await screen.findByRole('button', { name: /readiness-board/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load readiness-board');
    expect(screen.getByRole('button', { name: /readiness-api/ })).toBeInTheDocument();
  });
});
