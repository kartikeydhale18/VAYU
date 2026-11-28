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

export function formatTime12h(timeStr: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return timeStr;
  const hour24 = parseInt(match[1], 10);
  const mins = match[2];
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${mins} ${period}`;
}

function addOneHour(timeStr: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return timeStr;
  const nextHour = (parseInt(match[1], 10) + 1) % 24;
  return `${String(nextHour).padStart(2, '0')}:${match[2]}`;
}

/**
 * Find the lowest-PM2.5 consecutive 2-hour window across the supplied forecast points.
 * Returns null when insufficient forecast data exists.
 */
export function findSafestTwoHourWindow(hourlyForecast: HourlyPoint[] | undefined): SafestWindow | null {
  if (!hourlyForecast || hourlyForecast.length < 2) {
    return null;
  }

  const limit = hourlyForecast.length - 1;
  let bestIdx = 0;
  let bestAvg = Infinity;

  for (let i = 0; i < limit; i++) {
    const avg = (hourlyForecast[i].pm25 + hourlyForecast[i + 1].pm25) / 2;
    if (avg < bestAvg) {
      bestAvg = avg;
      bestIdx = i;
    }
  }

  const rawStart = hourlyForecast[bestIdx].time;
  const rawEnd = hourlyForecast[bestIdx + 2]?.time ?? addOneHour(hourlyForecast[bestIdx + 1].time);
  const startTime = formatTime12h(rawStart);
  const endTime = formatTime12h(rawEnd);

  return {
    startIdx: bestIdx,
    startTime,
    label: `${startTime} – ${endTime}`,
    avgPm25: Math.round(bestAvg),
  };
}
