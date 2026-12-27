import { roundTo } from './round-to.js';

describe('roundTo', () => {
  it('rounds to the given digits', () => {
    expect(roundTo(1.236, 2)).toBe(1.24);
  });

  it('rounds to an integer with zero digits', () => {
    expect(roundTo(2.5, 0)).toBe(3);
  });
});
