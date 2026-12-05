import { describe, expect, it } from 'vitest';
import { formatCost, formatDuration, formatPercent, formatRelative, middleTruncate } from './format';

describe('format', () => {
  it('never shows an unreported cost as $0', () => {
    expect(formatCost(null)).toBe('unknown');
    expect(formatCost(undefined)).toBe('unknown');
    expect(formatCost(0)).toBe('$0.00');
  });
  it('formats relative times', () => {
    const now = Date.parse('2026-12-05T12:00:00Z');
    expect(formatRelative('2026-12-05T11:59:50Z', now)).toBe('just now');
    expect(formatRelative('2026-12-05T11:30:00Z', now)).toBe('30m ago');
    expect(formatRelative('2026-12-05T06:00:00Z', now)).toBe('6h ago');
    expect(formatRelative('not a date', now)).toBe('not a date');
  });
  it('formats durations and percentages', () => {
    expect(formatDuration(0)).toBe('0s');
    expect(formatDuration(75)).toBe('1m 15s');
    expect(formatDuration(3725)).toBe('1h 2m');
    expect(formatPercent(0.672)).toBe('67.2%');
    expect(formatPercent(null)).toBe('—');
  });
  it('truncates the middle of long locators', () => {
    const out = middleTruncate('https://docs.python.org/3/library/itertools.html', 21);
    expect(out).toHaveLength(21);
    expect(out).toContain('…');
  });
});
