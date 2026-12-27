import { isBlank } from './is-blank.js';

describe('isBlank', () => {
  it('treats whitespace as blank', () => {
    expect(isBlank('  ')).toBe(true);
  });

  it('keeps text as not blank', () => {
    expect(isBlank(' a ')).toBe(false);
  });
});
