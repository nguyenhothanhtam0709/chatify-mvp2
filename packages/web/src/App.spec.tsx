import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { App } from './App.tsx';

describe('App', () => {
  it('increments the counter on click', async () => {
    const user = userEvent.setup();
    render(<App />);

    const button = screen.getByRole('button', { name: /count is 0/iu });
    await user.click(button);

    expect(button).toHaveTextContent('Count is 1');
  });
});
