import { describe, expect, it } from 'vitest';
import { formatCost, formatDollars, formatDuration, formatPercent, formatRelative, formatScore, formatSpan, middleTruncate, plural } from './format';

describe('format', () => {
  it('never shows an unreported cost as $0', () => {
    expect(formatCost(null)).toBe('Not reported');
    expect(formatCost(undefined)).toBe('Not reported');
    expect(formatCost(0)).toBe('$0.00');
  });
  it('formats relative times', () => {
    const now = Date.parse('2026-12-05T12:00:00Z');
    expect(formatRelative('2026-12-05T11:59:50Z', now)).toBe('just now');
    expect(formatRelative('2026-12-05T11:30:00Z', now)).toBe('30 minutes ago');
    expect(formatRelative('2026-12-05T06:00:00Z', now)).toBe('6 hours ago');
    expect(formatRelative('not a date', now)).toBe('not a date');
  });
  it('formats durations and percentages', () => {
    expect(formatDuration(0)).toBe('0 s');
    expect(formatDuration(75)).toBe('75 s');
    expect(formatDuration(46 * 60)).toBe('46 min');
    expect(formatDuration(3725)).toBe('1 h 2 min');
    expect(formatPercent(0.672)).toBe('67.2%');
    expect(formatPercent(null)).toBe('—');
  });
  it('writes a span of time, a count and a score the way they are said', () => {
    expect(formatSpan(20)).toBe('less than a minute');
    expect(formatSpan(60)).toBe('1 minute');
    expect(formatSpan(2 * 86400)).toBe('2 days');
    expect(plural(1, 'page')).toBe('1 page');
    expect(plural(1284, 'page')).toBe('1,284 pages');
    expect(formatScore(0.914)).toBe('91');
    expect(formatScore(null)).toBe('–');
    expect(formatDollars(250)).toBe('$250');
    expect(formatDollars(2.5)).toBe('$2.50');
  });
  it('truncates the middle of long locators', () => {
    const out = middleTruncate('https://docs.python.org/3/library/itertools.html', 21);
    expect(out).toHaveLength(21);
    expect(out).toContain('…');
  });
});
