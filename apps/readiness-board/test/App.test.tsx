import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { catalog, detail, mockFetch, summaries } from './fixtures';

describe('App', () => {
  it('loads apps, then shows detail for the selected app', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      mockFetch({ '/api/v1/apps': summaries, '/api/v1/catalog': catalog, '/api/v1/apps/readiness-api': detail }),
    );
    render(<App />);

    expect(screen.getByText('Loading apps…')).toBeInTheDocument();
    expect(await screen.findByText('1 of 2 apps ready everywhere')).toBeInTheDocument();
    expect(screen.getByText('Select an app to see its gates.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /readiness-api/ }));
    const panel = screen.getByRole('region', { name: 'Application detail' });
    expect(await within(panel).findByRole('heading', { name: 'readiness-api' })).toBeInTheDocument();
    expect(within(panel).getByText('Ready for testing.')).toBeInTheDocument();
  });

  it('shows an error with a working retry', async () => {
    let calls = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      mockFetch({
        '/api/v1/apps': () => (++calls === 1 ? new Response('down', { status: 503 }) : Response.json(summaries)),
        '/api/v1/catalog': catalog,
      }),
    );
    render(<App />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Request failed (503)');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('1 of 2 apps ready everywhere')).toBeInTheDocument();
  });

  it('reports detail failures without losing the list', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch({ '/api/v1/apps': summaries, '/api/v1/catalog': catalog }));
    render(<App />);
    await userEvent.click(await screen.findByRole('button', { name: /readiness-board/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load readiness-board');
    expect(screen.getByRole('button', { name: /readiness-api/ })).toBeInTheDocument();
  });
});
