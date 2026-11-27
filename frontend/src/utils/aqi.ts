export interface HourlyPoint {
  time: string;
  pm25: number;
  pm10: number;
  predicted_naqi: number;
}

export interface SafestWindow {
  startIdx: number;
  startTime: string;
  label: string;
  avgPm25: number;
}

function addOneHour(timeStr: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return timeStr;
  const nextHour = (parseInt(match[1], 10) + 1) % 24;
  return `${String(nextHour).padStart(2, '0')}:${match[2]}`;
}

/**
 * Find the lowest-PM2.5 consecutive 2-hour window from hourly forecast points.
 * Returns null when insufficient forecast data exists (never invents a fallback window).
 */
export function findSafestTwoHourWindow(hourlyForecast: HourlyPoint[] | undefined): SafestWindow | null {
  if (!hourlyForecast || hourlyForecast.length < 2) {
    return null;
  }

  let bestIdx = 0;
  let bestAvg = Infinity;
  const limit = Math.min(hourlyForecast.length - 1, 23);

  for (let i = 0; i < limit; i++) {
    const avg = (hourlyForecast[i].pm25 + hourlyForecast[i + 1].pm25) / 2;
    if (avg < bestAvg) {
      bestAvg = avg;
      bestIdx = i;
    }
  }

  const startTime = hourlyForecast[bestIdx].time;
  const endTime = hourlyForecast[bestIdx + 2]?.time ?? addOneHour(hourlyForecast[bestIdx + 1].time);

  return {
    startIdx: bestIdx,
    startTime,
    label: `${startTime} – ${endTime}`,
    avgPm25: Math.round(bestAvg),
  };
}
