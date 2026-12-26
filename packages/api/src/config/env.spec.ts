import { ZodError } from 'zod';

import { validateEnv } from './env.js';

describe('validateEnv', () => {
  it('defaults PORT to 3000', () => {
    expect(validateEnv({}).PORT).toBe(3000);
  });

  it('coerces PORT from a string', () => {
    expect(validateEnv({ PORT: '8080' }).PORT).toBe(8080);
  });

  it('rejects a non-numeric PORT', () => {
    expect(() => validateEnv({ PORT: 'abc' })).toThrow(ZodError);
  });
});
