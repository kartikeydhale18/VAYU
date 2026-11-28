import { describe, it, expect } from 'vitest';
import { findSafestTwoHourWindow, formatTime12h } from './aqi';

const pt = (time: string, pm25: number) => ({ time, pm25, pm10: pm25 * 1.5, predicted_naqi: 100 });

describe('formatTime12h', () => {
  it('formats 24h HH:MM strings to 12h AM/PM', () => {
    expect(formatTime12h('00:00')).toBe('12:00 AM');
    expect(formatTime12h('09:00')).toBe('9:00 AM');
    expect(formatTime12h('12:00')).toBe('12:00 PM');
    expect(formatTime12h('14:00')).toBe('2:00 PM');
    expect(formatTime12h('23:00')).toBe('11:00 PM');
    expect(formatTime12h('invalid')).toBe('invalid');
  });
});

describe('findSafestTwoHourWindow', () => {
  it('returns null for missing, single-point, or non-consecutive forecasts', () => {
    expect(findSafestTwoHourWindow(undefined)).toBeNull();
    expect(findSafestTwoHourWindow([])).toBeNull();
    expect(findSafestTwoHourWindow([pt('14:00', 30)])).toBeNull();
    expect(
      findSafestTwoHourWindow([pt('06:00', 20), pt('08:00', 20), pt('10:00', 20)])
    ).toBeNull();
  });

  it('prefers waking hours (06:00-21:00) over midnight lows', () => {
    const win = findSafestTwoHourWindow([
      pt('02:00', 5),
      pt('03:00', 5),
      pt('14:00', 25),
      pt('15:00', 25),
    ]);
    expect(win).not.toBeNull();
    expect(win?.startTime).toBe('2:00 PM');
    expect(win?.label).toBe('2:00 PM – 4:00 PM');
  });

  it('expands across equally clean afternoon hours within 60 ug/m3 cap', () => {
    const win = findSafestTwoHourWindow([
      pt('12:00', 48),
      pt('13:00', 22),
      pt('14:00', 23),
      pt('15:00', 22),
      pt('16:00', 23),
      pt('17:00', 45),
    ]);
    expect(win).not.toBeNull();
    expect(win?.durationHours).toBe(4);
    expect(win?.label).toBe('1:00 PM – 5:00 PM');
  });

  it('derives endpoint from last selected hour (+1h) when a gap follows', () => {
    const win = findSafestTwoHourWindow([
      pt('06:00', 20),
      pt('07:00', 20),
      pt('12:00', 20),
    ]);
    expect(win).not.toBeNull();
    expect(win?.durationHours).toBe(2);
    expect(win?.label).toBe('6:00 AM – 8:00 AM');
  });
});
