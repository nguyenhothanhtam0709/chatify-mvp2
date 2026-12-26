import { screen } from '@testing-library/react';
import { act } from 'react';
import type * as ReactDomClient from 'react-dom/client';

describe('web entry point', () => {
  // main.tsx never exposes its root, so capture it to unmount after each test.
  const roots: ReactDomClient.Root[] = [];

  beforeEach(() => {
    vi.resetModules();
    vi.doMock('react-dom/client', async (importOriginal) => {
      const original = await importOriginal<typeof ReactDomClient>();
      return {
        ...original,
        createRoot: (...args: Parameters<typeof original.createRoot>): ReactDomClient.Root => {
          const root = original.createRoot(...args);
          roots.push(root);
          return root;
        },
      };
    });
    document.body.replaceChildren();
  });

  afterEach(() => {
    act(() => {
      for (const root of roots.splice(0)) {
        root.unmount();
      }
    });
    vi.doUnmock('react-dom/client');
  });

  it('fails when the root element is missing', async () => {
    await expect(import('./main.tsx')).rejects.toThrow('Missing #root element in index.html');
  });

  it('renders the app into the root element', async () => {
    const root = document.createElement('div');
    root.id = 'root';
    document.body.append(root);

    await act(async () => {
      await import('./main.tsx');
    });

    expect(screen.getByRole('heading', { name: 'Get started' })).toBeInTheDocument();
  });
});
