const DECIMAL_BASE = 10;

export function roundTo(value: number, digits: number): number {
  const factor = DECIMAL_BASE ** digits;
  return Math.round(value * factor) / factor;
}
